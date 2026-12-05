import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { isSuperAdmin } from '../constants/crm';

export default function WhatsAppInboxPage() {
  const { user } = useAuth();
  const isAdmin = isSuperAdmin(user);

  const [conversations, setConversations] = useState([]);
  const [selectedConv, setSelectedConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [executives, setExecutives] = useState([]);

  const [mode, setMode] = useState('text');
  const [text, setText] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function loadConversations() {
    try {
      const res = await apiRequest('/whatsapp/conversations');
      setConversations(res.conversations || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadConversations();
    apiRequest('/whatsapp/templates').then((r) => setTemplates(r.templates || [])).catch(() => {});
    if (isAdmin) {
      apiRequest('/users/executives').then((r) => setExecutives(r.users || [])).catch(() => {});
    }
  }, [isAdmin]);

  async function openConversation(conv) {
    setError('');
    try {
      const res = await apiRequest(`/whatsapp/conversations/${conv._id}/messages`);
      setSelectedConv(res.conversation);
      setMessages(res.messages || []);
      loadConversations();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!selectedConv) return;
    if (mode === 'text' && !text.trim()) return;
    if (mode === 'template' && !selectedTemplate) return;

    setSending(true);
    setError('');
    try {
      const tpl = templates.find((t) => t.name === selectedTemplate);
      const res = await apiRequest(`/whatsapp/conversations/${selectedConv._id}/messages`, {
        method: 'POST',
        body:
          mode === 'template'
            ? { type: 'template', templateName: selectedTemplate, languageCode: tpl?.language || 'en_US' }
            : { type: 'text', text: text.trim() },
      });
      setMessages((prev) => [...prev, res.message]);
      setText('');
      loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleAssign(assignedTo) {
    if (!selectedConv) return;
    try {
      const res = await apiRequest(`/whatsapp/conversations/${selectedConv._id}/assign`, {
        method: 'PATCH',
        body: { assignedTo: assignedTo || null },
      });
      setSelectedConv(res.conversation);
      loadConversations();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">WhatsApp Inbox</h1>
          <p className="page-subtitle">
            Centralized WhatsApp Cloud API conversations, templates, and Click-to-WhatsApp attribution.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="wa-shell card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="wa-list">
          <div className="wa-list-header">Conversations ({conversations.length})</div>
          {conversations.length === 0 ? (
            <div style={{ padding: '1rem', fontSize: '0.85rem', color: 'var(--text-subtle)' }}>
              No WhatsApp conversations yet. Incoming messages via webhook will appear here automatically.
            </div>
          ) : (
            conversations.map((c) => (
              <button
                key={c._id}
                type="button"
                className={`wa-thread-item ${selectedConv?._id === c._id ? 'active' : ''}`}
                onClick={() => openConversation(c)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.88rem' }}>{c.customerName || c.phone}</strong>
                  {c.unreadCount > 0 && <span className="badge badge-dark">{c.unreadCount}</span>}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 2 }}>
                  {c.phone} {c.referral ? '• CTWA Ad' : ''}
                </div>
                <div className="wa-preview">{c.lastMessagePreview || 'No messages'}</div>
              </button>
            ))
          )}
        </div>

        <div className="wa-chat">
          {!selectedConv ? (
            <div style={{ margin: 'auto', color: 'var(--text-subtle)', fontSize: '0.9rem' }}>
              Select a conversation to view messages and reply.
            </div>
          ) : (
            <>
              <div className="wa-chat-header">
                <div>
                  <div style={{ fontWeight: 700 }}>{selectedConv.customerName || selectedConv.phone}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                    {selectedConv.phone}
                    {selectedConv.lead && ` • Lead Status: ${selectedConv.lead.status}`}
                  </div>
                </div>
                {isAdmin && (
                  <select
                    className="form-select"
                    style={{ width: 'auto', fontSize: '0.8rem' }}
                    value={selectedConv.assignedTo?._id || ''}
                    onChange={(e) => handleAssign(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {executives.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="wa-messages">
                {messages.map((m) => (
                  <div key={m._id} className={`wa-bubble ${m.direction}`}>
                    <div>{m.body}</div>
                    <div className="wa-meta">
                      {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {m.direction === 'outbound' && ` • ${m.status}`}
                    </div>
                  </div>
                ))}
              </div>

              <form className="wa-composer" onSubmit={handleSend}>
                <select
                  className="form-select"
                  style={{ width: 120 }}
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="text">Text</option>
                  <option value="template">Template</option>
                </select>

                {mode === 'text' ? (
                  <input
                    className="form-input"
                    placeholder="Type a WhatsApp reply..."
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                ) : (
                  <select
                    className="form-select"
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                  >
                    <option value="">Select approved template...</option>
                    {templates.map((t) => (
                      <option key={t.name} value={t.name}>{t.name} ({t.language})</option>
                    ))}
                  </select>
                )}

                <button type="submit" className="btn btn-primary" disabled={sending}>
                  <Send size={15} /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
