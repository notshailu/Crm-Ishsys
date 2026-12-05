import { parse } from "csv-parse/sync";
import Lead, { LEAD_STATUSES } from "../models/Lead.js";
import { normalizePhone } from "../utils/phone.js";
import { recordAudit } from "../services/auditService.js";
import { sendConversionEvent } from "../services/capiService.js";
import { isSuperAdmin } from "../middleware/auth.js";
import { getNextAutoAssignee } from "../services/leadAssignmentService.js";

function buildLeadScope(user) {
  if (isSuperAdmin(user)) return {};
  return { assignedTo: user._id };
}

function buildLeadFilter(query, user) {
  const {
    search,
    status,
    category,
    leadSource,
    assignedTo,
    campaignName,
    city,
    dateFrom,
    dateTo,
  } = query;

  const filter = { ...buildLeadScope(user) };

    if (category === "fresh") {
      filter.status = "New Lead";
    } else if (category === "connected") {
      filter.status = "Connected";
    } else if (category === "not_connected") {
      filter.status = "Contacted";
    } else if (category === "followups") {
      filter.nextFollowUp = { $ne: null };
      filter.status = { $nin: ["Won", "Lost"] };
    } else if (category === "qualified") {
      filter.status = {
        $in: ["Interested", "Demo Scheduled", "Demo Completed", "Negotiation"],
      };
    } else if (category === "payment") {
      filter.status = { $in: ["Payment Pending", "Won"] };
    }

    if (status && status !== "all") filter.status = status;
    if (leadSource && leadSource !== "all") filter.leadSource = leadSource;
    if (campaignName) filter.campaignName = new RegExp(campaignName, "i");
    if (city) filter.city = new RegExp(city, "i");
  if (isSuperAdmin(user) && assignedTo) {
      filter.assignedTo = assignedTo === "unassigned" ? null : assignedTo;
    }

    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (search) {
      const rx = new RegExp(search.trim(), "i");
      const norm = normalizePhone(search);
      filter.$or = [
        { name: rx },
        { phone: rx },
        { email: rx },
        { city: rx },
        { businessType: rx },
        { campaignName: rx },
        ...(norm ? [{ normalizedPhone: new RegExp(norm) }] : []),
      ];
    }

  return filter;
}

export async function listLeads(req, res, next) {
  try {
    const { page = 1, limit = 25 } = req.query;
    const filter = buildLeadFilter(req.query, req.user);

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(500, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .populate("assignedTo", "name email role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Lead.countDocuments(filter),
    ]);

    res.json({
      leads,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getLead(req, res, next) {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate("assignedTo", "name email role")
      .populate("notes.author", "name role")
      .populate("history.actor", "name role");

    if (!lead) return res.status(404).json({ message: "Lead not found" });

    if (
      !isSuperAdmin(req.user) &&
      String(lead.assignedTo?._id || "") !== String(req.user._id)
    ) {
      return res.status(403).json({ message: "Access denied to this lead" });
    }

    res.json({ lead });
  } catch (err) {
    next(err);
  }
}

export async function createLead(req, res, next) {
  try {
    const {
      name,
      phone,
      email,
      city,
      businessType,
      leadSource,
      campaignName,
      adSetName,
      adName,
      assignedTo,
      status,
      nextFollowUp,
      notesSummary,
      dealValue,
    } = req.body;

    const normalized = normalizePhone(phone);
    if (!normalized) {
      return res
        .status(400)
        .json({ message: "Valid phone number is required" });
    }

    const existing = await Lead.findOne({ normalizedPhone: normalized });
    if (existing) {
      return res.status(409).json({
        message: `Duplicate lead detected for phone ${phone} (${existing.name})`,
        existingLeadId: existing._id,
      });
    }

    let assignee = isSuperAdmin(req.user) ? assignedTo || null : req.user._id;
    if (isSuperAdmin(req.user) && assignedTo === "auto") {
      assignee = await getNextAutoAssignee();
    }

    const lead = await Lead.create({
      name,
      phone,
      normalizedPhone: normalized,
      email: email || "",
      city: city || "",
      businessType: businessType || "",
      leadSource: leadSource || "Manual",
      campaignName: campaignName || "",
      adSetName: adSetName || "",
      adName: adName || "",
      assignedTo: assignee,
      status: LEAD_STATUSES.includes(status) ? status : "New Lead",
      nextFollowUp: nextFollowUp || null,
      notesSummary: notesSummary || "",
      dealValue: Number(dealValue) || 0,
      history: [
        {
          action: "Lead Created",
          details: `Created via ${leadSource || "Manual"}`,
          actor: req.user._id,
        },
      ],
    });

    await recordAudit({
      actor: req.user._id,
      action: "LEAD_CREATE",
      entityType: "Lead",
      entityId: lead._id,
      description: `Created lead ${lead.name} (${lead.phone})`,
      ipAddress: req.ip,
    });

    const populated = await Lead.findById(lead._id).populate(
      "assignedTo",
      "name email role",
    );
    res.status(201).json({ lead: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateLead(req, res, next) {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ message: "Lead not found" });

    if (
      !isSuperAdmin(req.user) &&
      String(lead.assignedTo || "") !== String(req.user._id)
    ) {
      return res.status(403).json({ message: "Access denied to this lead" });
    }

    const historyEntries = [];
    const updatableFields = [
      "name",
      "email",
      "city",
      "businessType",
      "leadSource",
      "campaignName",
      "adSetName",
      "adName",
      "notesSummary",
      "consentGiven",
    ];

    for (const field of updatableFields) {
      if (req.body[field] !== undefined) {
        lead[field] = req.body[field];
      }
    }

    if (req.body.phone && req.body.phone !== lead.phone) {
      const norm = normalizePhone(req.body.phone);
      const dup = await Lead.findOne({
        normalizedPhone: norm,
        _id: { $ne: lead._id },
      });
      if (dup) {
        return res.status(409).json({
          message: `Another lead (${dup.name}) already uses this phone.`,
        });
      }
      lead.phone = req.body.phone;
      lead.normalizedPhone = norm;
      historyEntries.push({
        action: "Phone Updated",
        details: `Updated to ${req.body.phone}`,
        actor: req.user._id,
      });
    }

    if (req.body.status && req.body.status !== lead.status) {
      if (!LEAD_STATUSES.includes(req.body.status)) {
        return res.status(400).json({ message: "Invalid lead status" });
      }
      historyEntries.push({
        action: "Status Changed",
        details: `${lead.status} → ${req.body.status}`,
        actor: req.user._id,
      });
      lead.status = req.body.status;
    }

    if (isSuperAdmin(req.user) && req.body.assignedTo !== undefined) {
      const nextAssignee = req.body.assignedTo || null;
      if (String(nextAssignee || "") !== String(lead.assignedTo || "")) {
        lead.assignedTo = nextAssignee;
        historyEntries.push({
          action: "Lead Assigned",
          details: nextAssignee ? "Assigned to sales executive" : "Unassigned",
          actor: req.user._id,
        });
      }
    }

    if (req.body.nextFollowUp !== undefined) {
      lead.nextFollowUp = req.body.nextFollowUp || null;
      historyEntries.push({
        action: "Follow-up Updated",
        details: req.body.nextFollowUp
          ? `Scheduled for ${new Date(req.body.nextFollowUp).toLocaleString()}`
          : "Cleared",
        actor: req.user._id,
      });
    }

    if (req.body.dealValue !== undefined) {
      lead.dealValue = Number(req.body.dealValue) || 0;
    }

    if (historyEntries.length > 0) {
      lead.history.push(...historyEntries);
    }

    await lead.save();

    if (req.body.status === "Interested") {
      sendConversionEvent({ lead, eventName: "QualifiedLead" });
    } else if (req.body.status === "Demo Completed") {
      sendConversionEvent({ lead, eventName: "DemoCompleted" });
    }

    await recordAudit({
      actor: req.user._id,
      action: "LEAD_UPDATE",
      entityType: "Lead",
      entityId: lead._id,
      description: `Updated lead ${lead.name}`,
      metadata: { changes: historyEntries.map((h) => h.action) },
      ipAddress: req.ip,
    });

    const populated = await Lead.findById(lead._id)
      .populate("assignedTo", "name email role")
      .populate("notes.author", "name role")
      .populate("history.actor", "name role");

    res.json({ lead: populated });
  } catch (err) {
    next(err);
  }
}

export async function addLeadNote(req, res, next) {
  try {
    const { text } = req.body;
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ message: "Lead not found" });

    if (
      !isSuperAdmin(req.user) &&
      String(lead.assignedTo || "") !== String(req.user._id)
    ) {
      return res.status(403).json({ message: "Access denied" });
    }

    lead.notes.push({ text, author: req.user._id });
    lead.history.push({
      action: "Note Added",
      details: text.slice(0, 120),
      actor: req.user._id,
    });
    await lead.save();

    if (req.body.status === "Interested") {
      sendConversionEvent({ lead, eventName: "QualifiedLead" });
    } else if (req.body.status === "Demo Completed") {
      sendConversionEvent({ lead, eventName: "DemoCompleted" });
    }

    const populated = await Lead.findById(lead._id)
      .populate("assignedTo", "name email role")
      .populate("notes.author", "name role")
      .populate("history.actor", "name role");

    res.json({ lead: populated });
  } catch (err) {
    next(err);
  }
}

export async function bulkAssignLeads(req, res, next) {
  try {
    const { leadIds, assignedTo } = req.body;
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ message: "Select at least one lead" });
    }

    const result = await Lead.updateMany(
      { _id: { $in: leadIds } },
      {
        $set: { assignedTo: assignedTo || null },
        $push: {
          history: {
            action: "Bulk Assigned",
            details: assignedTo
              ? "Assigned via bulk action"
              : "Unassigned via bulk action",
            actor: req.user._id,
            createdAt: new Date(),
          },
        },
      },
    );

    await recordAudit({
      actor: req.user._id,
      action: "LEAD_BULK_ASSIGN",
      entityType: "Lead",
      description: `Bulk assigned ${result.modifiedCount} leads`,
      ipAddress: req.ip,
    });

    res.json({ modifiedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

export async function importLeadsCsv(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "CSV file is required" });
    }

    const records = parse(req.file.buffer.toString("utf-8"), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    let imported = 0;
    let skippedDuplicates = 0;
    const errors = [];

    for (let i = 0; i < records.length; i += 1) {
      const row = records[i];
      const name = row.name || row.Name || row["Customer Name"] || "";
      const phone = row.phone || row.Phone || row["Phone Number"] || "";
      const normalized = normalizePhone(phone);

      if (!name || !normalized) {
        errors.push(`Row ${i + 2}: Missing name or valid phone`);
        continue;
      }

      const exists = await Lead.findOne({ normalizedPhone: normalized }).select(
        "_id",
      );
      if (exists) {
        skippedDuplicates += 1;
        continue;
      }

      await Lead.create({
        name,
        phone,
        normalizedPhone: normalized,
        email: row.email || row.Email || "",
        city: row.city || row.City || "",
        businessType: row.businessType || row["Business Type"] || "",
        leadSource: row.leadSource || row["Lead Source"] || "CSV Import",
        campaignName: row.campaignName || row["Campaign Name"] || "",
        adSetName: row.adSetName || row["Ad Set Name"] || "",
        adName: row.adName || row["Ad Name"] || "",
        assignedTo: isSuperAdmin(req.user) ? null : req.user._id,
        notesSummary: row.notes || row.Notes || "",
        history: [
          {
            action: "Imported via CSV",
            details: `Row ${i + 2}`,
            actor: req.user._id,
          },
        ],
      });
      imported += 1;
    }

    await recordAudit({
      actor: req.user._id,
      action: "LEAD_CSV_IMPORT",
      entityType: "Lead",
      description: `CSV import: ${imported} imported, ${skippedDuplicates} duplicates skipped`,
      ipAddress: req.ip,
    });

    res.json({ imported, skippedDuplicates, errors });
  } catch (err) {
    next(err);
  }
}

export async function deleteLead(req, res, next) {
  try {
    const lead = await Lead.findByIdAndDelete(req.params.id);
    if (!lead) return res.status(404).json({ message: "Lead not found" });

    await recordAudit({
      actor: req.user._id,
      action: "LEAD_DELETE",
      entityType: "Lead",
      entityId: req.params.id,
      description: `Deleted lead ${lead.name}`,
      ipAddress: req.ip,
    });

    res.json({ message: "Lead deleted" });
  } catch (err) {
    next(err);
  }
}

export async function getLeadCategoryCounts(req, res, next) {
  try {
    const scope = buildLeadScope(req.user);
    const [
      all,
      fresh,
      connected,
      not_connected,
      followups,
      qualified,
      payment,
    ] = await Promise.all([
      Lead.countDocuments(scope),
      Lead.countDocuments({ ...scope, status: "New Lead" }),
      Lead.countDocuments({ ...scope, status: "Connected" }),
      Lead.countDocuments({ ...scope, status: "Contacted" }),
      Lead.countDocuments({
        ...scope,
        nextFollowUp: { $ne: null },
        status: { $nin: ["Won", "Lost"] },
      }),
      Lead.countDocuments({
        ...scope,
        status: {
          $in: [
            "Interested",
            "Demo Scheduled",
            "Demo Completed",
            "Negotiation",
          ],
        },
      }),
      Lead.countDocuments({
        ...scope,
        status: { $in: ["Payment Pending", "Won"] },
      }),
    ]);

    res.json({
      counts: {
        all,
        fresh,
        connected,
        not_connected,
        followups,
        qualified,
        payment,
      },
    });
  } catch (err) {
    next(err);
  }
}


export async function assignLeadsByRange(req, res, next) {
  try {
    const { fromIndex, toIndex, assignedTo, filters = {} } = req.body;
    const from = Math.max(1, Number(fromIndex) || 1);
    const to = Math.max(from, Number(toIndex) || from);
    const count = to - from + 1;

    if (count > 500) {
      return res.status(400).json({ message: 'You can assign at most 500 leads per range operation' });
    }

    const filter = buildLeadFilter(filters, req.user);
    const targets = await Lead.find(filter)
      .sort({ createdAt: -1 })
      .skip(from - 1)
      .limit(count)
      .select('_id');

    const ids = targets.map((t) => t._id);
    if (ids.length === 0) {
      return res.json({ modifiedCount: 0, fromIndex: from, toIndex: to });
    }

    const result = await Lead.updateMany(
      { _id: { $in: ids } },
      {
        $set: { assignedTo: assignedTo || null },
        $push: {
          history: {
            action: 'Range Assigned',
            details: assignedTo
              ? `Assigned in range #${from}–#${to}`
              : `Unassigned in range #${from}–#${to}`,
            actor: req.user._id,
            createdAt: new Date(),
          },
        },
      }
    );

    await recordAudit({
      actor: req.user._id,
      action: 'LEAD_RANGE_ASSIGN',
      entityType: 'Lead',
      description: `Range assigned leads #${from}–#${to} (${result.modifiedCount} updated)`,
      ipAddress: req.ip,
    });

    res.json({ modifiedCount: result.modifiedCount, fromIndex: from, toIndex: to });
  } catch (err) {
    next(err);
  }
}


export async function getRangeStats(req, res, next) {
  try {
    const filter = buildLeadFilter(req.query, req.user);
    const [total, unassigned, fresh] = await Promise.all([
      Lead.countDocuments(filter),
      Lead.countDocuments({ ...filter, assignedTo: null }),
      Lead.countDocuments({ ...filter, status: 'New Lead' }),
    ]);

    res.json({
      total,
      unassigned,
      assigned: Math.max(0, total - unassigned),
      fresh,
    });
  } catch (err) {
    next(err);
  }
}
