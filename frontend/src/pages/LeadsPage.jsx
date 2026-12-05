import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Search, SlidersHorizontal, Upload, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDebounce, useThrottleCallback } from '../hooks/useDebounce';
import {
  formatCurrency,
  getStatusBadgeClass,
  isSuperAdmin,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from '../constants/crm';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  city: '',
  businessType: '',
  leadSource: 'Manual',
  campaignName: '',
  adSetName: '',
  adName: '',
  assignedTo: '',
  status: 'New Lead',
  nextFollowUp: '',
  dealValue: '',
  notesSummary: '',
};

export default function LeadsPage() {
  const { user } = useAuth();
  const isAdmin = isSuperAdmin(user);
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || '';

  const [leads, setLeads] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, pages: 1 });
  const [executives, setExecutives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [execFilter, setExecFilter] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [campaignsList, setCampaignsList] = useState([]);
  const [cityFilter, setCityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const debouncedSearch = useDebounce(search, 350);
  const debouncedCity = useDebounce(cityFilter, 350);

  // Selection & Bulk Assign
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkExec, setBulkExec] = useState('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvResult, setCsvResult] = useState(null);
  const [syncingMeta, setSyncingMeta] = useState(false);
  const [showMetaFormsModal, setShowMetaFormsModal] = useState(false);
  const [metaForms, setMetaForms] = useState([]);
  const [selectedFormIds, setSelectedFormIds] = useState([]);

  const [showRangeModal, setShowRangeModal] = useState(false);
  const [rangeForm, setRangeForm] = useState({ fromIndex: 1, toIndex: 50, assignedTo: '', campaignName: '' });
  const [rangeStats, setRangeStats] = useState(null);

  const [activeLead, setActiveLead] = useState(null);
  const [noteText, setNoteText] = useState('');

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (category) params.set('category', category);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (sourceFilter !== 'all') params.set('leadSource', sourceFilter);
      if (isAdmin && execFilter) params.set('assignedTo', execFilter);
      if (campaignFilter) params.set('campaignName', campaignFilter);
      if (debouncedCity.trim()) params.set('city', debouncedCity.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      params.set('page', String(page));
      params.set('limit', '25');

      const res = await apiRequest(`/leads?${params.toString()}`);
      setLeads(res.leads || []);
      setPagination(res.pagination || { total: 0, page: 1, limit: 25, pages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category, statusFilter, sourceFilter, execFilter, campaignFilter, debouncedCity, dateFrom, dateTo, page, isAdmin]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    apiRequest('/users/executives')
      .then((res) => setExecutives(res.users || []))
      .catch(() => { });
    if (isAdmin) {
      apiRequest('/meta/campaigns')
        .then((res) => setCampaignsList((res.campaigns || []).map((c) => c.name)))
        .catch(() => { });
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!showRangeModal) return;
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (category) params.set('category', category);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (sourceFilter !== 'all') params.set('leadSource', sourceFilter);
    if (execFilter) params.set('assignedTo', execFilter);
    const cmp = rangeForm.campaignName || campaignFilter;
    if (cmp) params.set('campaignName', cmp);
    if (debouncedCity.trim()) params.set('city', debouncedCity.trim());
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    apiRequest(`/leads/range-stats?${params.toString()}`)
      .then((res) => setRangeStats(res))
      .catch(() => { });
  }, [showRangeModal, rangeForm.campaignName, debouncedSearch, category, statusFilter, sourceFilter, execFilter, campaignFilter, debouncedCity, dateFrom, dateTo]);

  async function handleCreateLead(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/leads', {
        method: 'POST',
        body: {
          ...form,
          dealValue: Number(form.dealValue) || 0,
          assignedTo: form.assignedTo || null,
          nextFollowUp: form.nextFollowUp || null,
        },
      });
      setShowAddModal(false);
      setForm(EMPTY_FORM);
      setNotice('Lead created successfully.');
      fetchLeads();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCsvUpload(e) {
    e.preventDefault();
    if (!csvFile) return;
    setSaving(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      const res = await apiRequest('/leads/import-csv', {
        method: 'POST',
        body: fd,
      });
      setCsvResult(res);
      fetchLeads();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkAssign() {
    if (selectedIds.length === 0) return;
    try {
      await apiRequest('/leads/bulk-assign', {
        method: 'POST',
        body: { leadIds: selectedIds, assignedTo: bulkExec || null },
      });
      setSelectedIds([]);
      setNotice('Leads assigned.');
      fetchLeads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function openLeadDetail(leadId) {
    try {
      const res = await apiRequest(`/leads/${leadId}`);
      setActiveLead(res.lead);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpdateActiveLead(updates) {
    if (!activeLead) return;
    try {
      const res = await apiRequest(`/leads/${activeLead._id}`, {
        method: 'PATCH',
        body: updates,
      });
      setActiveLead(res.lead);
      fetchLeads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!activeLead || !noteText.trim()) return;
    try {
      const res = await apiRequest(`/leads/${activeLead._id}/notes`, {
        method: 'POST',
        body: { text: noteText.trim() },
      });
      setActiveLead(res.lead);
      setNoteText('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function openMetaSyncModal() {
    setError('');
    setShowMetaFormsModal(true);
    try {
      const res = await apiRequest('/meta/forms');
      const forms = res.forms || [];
      setMetaForms(forms);
      setSelectedFormIds(forms.filter((f) => f.leads_count > 0).map((f) => f.id));
    } catch (err) {
      setError(err.message);
      setShowMetaFormsModal(false);
    }
  }

  const handleSyncMetaLeads = useThrottleCallback(async () => {
    if (selectedFormIds.length === 0) return;
    setSyncingMeta(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/meta/sync-leads', {
        method: 'POST',
        body: { formIds: selectedFormIds },
      });
      setShowMetaFormsModal(false);
      setNotice(`Meta Sync: ${res.imported} new leads imported (${res.skippedDuplicates} duplicates/empty skipped across ${res.formsCount} selected forms).`);
      fetchLeads();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncingMeta(false);
    }
  }, 1500);

  async function handleQuickStatusChange(leadId, nextStatus) {
    setError('');
    try {
      await apiRequest(`/leads/${leadId}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      fetchLeads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRangeAssign(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/leads/assign-range', {
        method: 'POST',
        body: {
          fromIndex: Number(rangeForm.fromIndex),
          toIndex: Number(rangeForm.toIndex),
          assignedTo: rangeForm.assignedTo || null,
          filters: {
            search: search.trim() || undefined,
            category: category || undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
            leadSource: sourceFilter !== 'all' ? sourceFilter : undefined,
            assignedTo: execFilter || undefined,
            campaignName: rangeForm.campaignName || campaignFilter || undefined,
            city: cityFilter.trim() || undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
          },
        },
      });
      setShowRangeModal(false);
      setNotice(`Assigned ${res.modifiedCount} leads (#${res.fromIndex} to #${res.toIndex}).`);
      fetchLeads();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function toggleSelectAll(checked) {
    if (checked) {
      setSelectedIds(leads.map((l) => l._id));
    } else {
      setSelectedIds([]);
    }
  }

  function toggleSelectOne(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Leads
            {category && (
              <span style={{ fontWeight: 500, color: 'var(--text-subtle)', fontSize: '1.1rem' }}>
                {' '}— {({
                  fresh: 'Fresh',
                  connected: 'Connected',
                  not_connected: 'Not Connected',
                  followups: 'Follow-ups',
                  qualified: 'Qualified',
                  payment: 'Payment',
                }[category] || category)}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            Centralized lead directory with duplicate protection and attribution.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {isAdmin && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setRangeForm((prev) => ({ ...prev, campaignName: campaignFilter || '' }));
                  setShowRangeModal(true);
                }}
              >
                Range Assign (X–Y)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={openMetaSyncModal}
                disabled={syncingMeta}
              >
                <RefreshCw size={16} /> Sync Meta Leads
              </button>
            </>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setCsvResult(null);
              setCsvFile(null);
              setShowCsvModal(true);
            }}
          >
            <Upload size={16} /> Import CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} /> Add Lead
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="filter-bar" style={{ gridTemplateColumns: isAdmin ? '1.6fr 1fr 1fr 1fr auto' : '2fr 1fr 1fr auto' }}>
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              className="form-input"
              style={{ paddingLeft: '2.1rem' }}
              placeholder="Search name, phone, email, city..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          {isAdmin && (
            <select
              className="form-select"
              value={execFilter}
              onChange={(e) => {
                setPage(1);
                setExecFilter(e.target.value);
              }}
              aria-label="Filter by Intern or Executive"
            >
              <option value="">All Interns / Executives</option>
              <option value="unassigned">Unassigned</option>
              {executives
                .filter((ex) => ['intern', 'executive', 'super_admin'].includes(ex.role))
                .map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.role === 'intern' ? 'Intern' : ex.role === 'executive' ? 'Exec' : 'Admin'})
                  </option>
                ))}
            </select>
          )}
          <select
            className="form-select"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="all">All Statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="form-select"
            value={campaignFilter}
            onChange={(e) => {
              setPage(1);
              setCampaignFilter(e.target.value);
            }}
          >
            <option value="">All Campaigns</option>
            {campaignsList.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <button
            type="button"
            className={`btn ${showMoreFilters ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowMoreFilters((v) => !v)}
          >
            <SlidersHorizontal size={15} /> Filters
          </button>
        </div>

        {showMoreFilters && (
          <div className="filter-bar" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginTop: '0.65rem' }}>
            <select
              className="form-select"
              value={sourceFilter}
              onChange={(e) => {
                setPage(1);
                setSourceFilter(e.target.value);
              }}
            >
              <option value="all">All Sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              className="form-input"
              placeholder="Filter by city..."
              value={cityFilter}
              onChange={(e) => {
                setPage(1);
                setCityFilter(e.target.value);
              }}
            />
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                type="date"
                className="form-input"
                value={dateFrom}
                onChange={(e) => {
                  setPage(1);
                  setDateFrom(e.target.value);
                }}
                aria-label="Created from"
              />
              <input
                type="date"
                className="form-input"
                value={dateTo}
                onChange={(e) => {
                  setPage(1);
                  setDateTo(e.target.value);
                }}
                aria-label="Created to"
              />
            </div>
          </div>
        )}

        {isAdmin && selectedIds.length > 0 && (
          <div className="bulk-bar">
            <span>{selectedIds.length} selected</span>
            <select
              className="form-select"
              style={{ maxWidth: 220 }}
              value={bulkExec}
              onChange={(e) => setBulkExec(e.target.value)}
            >
              <option value="">Unassign</option>
              {executives.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.name}</option>
              ))}
            </select>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleBulkAssign}>
              Assign Selected
            </button>
          </div>
        )}
      </div>

      <div className="card">
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading leads...</p>
        ) : leads.length === 0 ? (
          <p className="empty-hint">No leads found matching your filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {isAdmin && (
                    <th style={{ width: 36 }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.length === leads.length && leads.length > 0}
                        onChange={(e) => toggleSelectAll(e.target.checked)}
                      />
                    </th>
                  )}
                  <th style={{ width: 52 }}>#</th>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>City / Business</th>
                  <th>Source / Campaign</th>
                  <th>Executive</th>
                  <th>Status</th>
                  <th>Deal Value</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, idx) => (
                  <tr
                    key={lead._id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => openLeadDetail(lead._id)}
                  >
                    {isAdmin && (
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(lead._id)}
                          onChange={() => toggleSelectOne(lead._id)}
                        />
                      </td>
                    )}
                    <td style={{ color: 'var(--text-subtle)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {(page - 1) * pagination.limit + idx + 1}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{lead.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                        {lead.email || '—'}
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <a href={`tel:${lead.phone}`} style={{ color: 'var(--accent)', fontWeight: 500 }}>
                        {lead.phone}
                      </a>
                    </td>
                    <td>
                      <div>{lead.city || '—'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                        {lead.businessType || ''}
                      </div>
                    </td>
                    <td>
                      <div>{lead.leadSource}</div>
                      {lead.campaignName && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                          {lead.campaignName}
                        </div>
                      )}
                    </td>
                    <td>{lead.assignedTo?.name || 'Unassigned'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className="form-select"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.78rem', width: 'auto', minWidth: 145 }}
                        value={lead.status}
                        onChange={(e) => handleQuickStatusChange(lead._id, e.target.value)}
                        aria-label={`Call outcome for ${lead.name}`}
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s === 'New Lead' ? 'Fresh (New Lead)' : s === 'Contacted' ? 'Not Connected' : s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{formatCurrency(lead.dealValue)}</td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)', fontSize: '0.84rem' }}>
            <span style={{ color: 'var(--text-muted)' }}>
              Page {pagination.page} of {pagination.pages} ({pagination.total} total leads)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= pagination.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add New Lead</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateLead}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Customer Name *</label>
                  <input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number *</label>
                  <input className="form-input" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input className="form-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Business Type</label>
                  <input className="form-input" value={form.businessType} onChange={(e) => setForm({ ...form, businessType: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Lead Source</label>
                  <select className="form-select" value={form.leadSource} onChange={(e) => setForm({ ...form, leadSource: e.target.value })}>
                    {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Campaign Name</label>
                  <input className="form-input" value={form.campaignName} onChange={(e) => setForm({ ...form, campaignName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Ad Set Name</label>
                  <input className="form-input" value={form.adSetName} onChange={(e) => setForm({ ...form, adSetName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Ad Name</label>
                  <input className="form-input" value={form.adName} onChange={(e) => setForm({ ...form, adName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Deal Value (INR)</label>
                  <input type="number" className="form-input" value={form.dealValue} onChange={(e) => setForm({ ...form, dealValue: e.target.value })} />
                </div>
                {isAdmin && (
                  <div className="form-group">
                    <label className="form-label">Assign Executive</label>
                    <select className="form-select" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}>
                      <option value="">Unassigned</option>
                      <option value="auto">Auto-Assign (Round-Robin)</option>
                      {executives.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Next Follow-up</label>
                  <input type="datetime-local" className="form-input" value={form.nextFollowUp} onChange={(e) => setForm({ ...form, nextFollowUp: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-textarea" rows={2} value={form.notesSummary} onChange={(e) => setForm({ ...form, notesSummary: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsvModal && (
        <div className="modal-backdrop" onClick={() => setShowCsvModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Import Leads via CSV</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCsvModal(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Include columns such as <code>name</code>, <code>phone</code>, <code>email</code>, <code>city</code>, <code>businessType</code>, <code>leadSource</code>, <code>campaignName</code>. Duplicates are automatically skipped by normalized phone number.
            </p>
            <form onSubmit={handleCsvUpload}>
              <div className="form-group">
                <input
                  type="file"
                  accept=".csv"
                  required
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
              </div>
              {csvResult && (
                <div className="alert alert-success">
                  Imported: <strong>{csvResult.imported}</strong> | Duplicates skipped: <strong>{csvResult.skippedDuplicates}</strong>
                  {csvResult.errors?.length > 0 && ` | Errors: ${csvResult.errors.length}`}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCsvModal(false)}>Close</button>
                <button type="submit" className="btn btn-primary" disabled={saving || !csvFile}>
                  {saving ? 'Importing...' : 'Upload & Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Detail Modal */}
      {activeLead && (
        <div className="modal-backdrop" onClick={() => setActiveLead(null)}>
          <div className="modal-card" style={{ maxWidth: 700 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 style={{ marginBottom: 4 }}>{activeLead.name}</h2>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-subtle)' }}>
                  {activeLead.phone} • {activeLead.email || 'No email'} • {activeLead.city || 'No city'}
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveLead(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="form-grid-2" style={{ marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Lead Status</label>
                <select
                  className="form-select"
                  value={activeLead.status}
                  onChange={(e) => handleUpdateActiveLead({ status: e.target.value })}
                >
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              {isAdmin && (
                <div className="form-group">
                  <label className="form-label">Assigned Executive</label>
                  <select
                    className="form-select"
                    value={activeLead.assignedTo?._id || ''}
                    onChange={(e) => handleUpdateActiveLead({ assignedTo: e.target.value || null })}
                  >
                    <option value="">Unassigned</option>
                    {executives.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Deal Value (INR)</label>
                <input
                  type="number"
                  className="form-input"
                  defaultValue={activeLead.dealValue || 0}
                  onBlur={(e) => handleUpdateActiveLead({ dealValue: Number(e.target.value) || 0 })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Next Follow-up</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  defaultValue={activeLead.nextFollowUp ? new Date(activeLead.nextFollowUp).toISOString().slice(0, 16) : ''}
                  onBlur={(e) => handleUpdateActiveLead({ nextFollowUp: e.target.value || null })}
                />
              </div>
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              <strong>Attribution:</strong> {activeLead.leadSource}
              {activeLead.campaignName && ` / ${activeLead.campaignName}`}
              {activeLead.adSetName && ` / ${activeLead.adSetName}`}
              {activeLead.adName && ` / ${activeLead.adName}`}
            </div>

            <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '1rem 0' }} />

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Internal Notes</h3>
            <form onSubmit={handleAddNote} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <input
                className="form-input"
                placeholder="Add internal note..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">Add</button>
            </form>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1rem' }}>
              {(activeLead.notes || []).length === 0 ? (
                <p className="empty-hint">No notes yet.</p>
              ) : (
                [...activeLead.notes].reverse().map((n) => (
                  <div key={n._id} style={{ padding: '0.5rem 0.75rem', background: 'var(--surface-muted)', borderRadius: 6, fontSize: '0.85rem' }}>
                    <div>{n.text}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: 2 }}>
                      {n.author?.name || 'System'} • {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Lead History</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: 180, overflowY: 'auto' }}>
              {[...(activeLead.history || [])].reverse().map((h, idx) => (
                <div key={idx} style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <strong>{h.action}</strong> — {h.details}{' '}
                  <span style={{ color: 'var(--text-subtle)' }}>
                    ({h.actor?.name || 'System'} • {new Date(h.createdAt).toLocaleString()})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Select Specific Meta Forms / Campaigns Modal */}
      {showMetaFormsModal && (
        <div className="modal-backdrop" onClick={() => setShowMetaFormsModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Select Meta Lead Forms / Campaigns</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMetaFormsModal(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
              Choose which Facebook/Instagram Instant Forms you want to sync into CRM Leads.
            </p>
            {metaForms.length === 0 ? (
              <p className="empty-hint">Loading forms from Meta...</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem', maxHeight: 280, overflowY: 'auto' }}>
                {metaForms.map((f) => {
                  const checked = selectedFormIds.includes(f.id);
                  return (
                    <label
                      key={f.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.6rem 0.75rem',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.86rem', fontWeight: 500 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFormIds((prev) => [...prev, f.id]);
                            } else {
                              setSelectedFormIds((prev) => prev.filter((id) => id !== f.id));
                            }
                          }}
                        />
                        {f.name}
                      </span>
                      <span className="badge">{f.leads_count ?? 0} leads</span>
                    </label>
                  );
                })}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  setSelectedFormIds(
                    selectedFormIds.length === metaForms.length ? [] : metaForms.map((f) => f.id)
                  )
                }
              >
                {selectedFormIds.length === metaForms.length ? 'Deselect All' : 'Select All'}
              </button>
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowMetaFormsModal(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={syncingMeta || selectedFormIds.length === 0}
                  onClick={handleSyncMetaLeads}
                >
                  {syncingMeta ? 'Syncing...' : `Sync Selected (${selectedFormIds.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Range Assign (X to Y) Modal */}
      {showRangeModal && (
        <div className="modal-backdrop" onClick={() => setShowRangeModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Assign Leads by Range (#X to #Y)</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRangeModal(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
              Assigns leads matching your selection in order from row <strong>#X</strong> to <strong>#Y</strong>.
            </p>
            {rangeStats && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.5rem', marginBottom: '1rem' }}>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-subtle)' }}>TOTAL</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{rangeStats.total}</div>
                </div>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-subtle)' }}>UNASSIGNED</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--warning)' }}>{rangeStats.unassigned}</div>
                </div>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-subtle)' }}>ASSIGNED</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--success)' }}>{rangeStats.assigned}</div>
                </div>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-subtle)' }}>FRESH</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{rangeStats.fresh}</div>
                </div>
              </div>
            )}
            <form onSubmit={handleRangeAssign}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">From Lead # *</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    required
                    value={rangeForm.fromIndex}
                    onChange={(e) => setRangeForm({ ...rangeForm, fromIndex: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">To Lead # *</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    required
                    value={rangeForm.toIndex}
                    onChange={(e) => setRangeForm({ ...rangeForm, toIndex: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Campaign (Optional)</label>
                <select
                  className="form-select"
                  value={rangeForm.campaignName}
                  onChange={(e) => setRangeForm({ ...rangeForm, campaignName: e.target.value })}
                >
                  <option value="">All Campaigns (use current view)</option>
                  {campaignsList.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Assign To (Intern / Sales Executive) *</label>
                <select
                  className="form-select"
                  required
                  value={rangeForm.assignedTo}
                  onChange={(e) => setRangeForm({ ...rangeForm, assignedTo: e.target.value })}
                >
                  <option value="">Select team member...</option>
                  {executives
                    .filter((u) => ['intern', 'executive', 'super_admin'].includes(u.role))
                    .map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.role})
                      </option>
                    ))}
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowRangeModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Assigning...' : 'Assign Range'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
