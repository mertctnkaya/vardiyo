import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAppStore, isAdminUser } from '../../store/useAppStore';
import type { ContactMessage, TicketReply } from '../../types';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const extractStoragePath = (raw: string): string | null => {
  if (!raw) return null;
  const marker = '/support_attachments/';
  const idx = raw.indexOf(marker);
  if (idx !== -1) {
    return raw.slice(idx + marker.length).split('?')[0];
  }
  if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
    return raw;
  }
  return null;
};

interface TicketChatProps {
  ticket: ContactMessage;
  onCloseTicket: () => void;
}

export default function TicketChat({ ticket, onCloseTicket }: TicketChatProps) {
  const { user, settings } = useAppStore();
  const [replies, setReplies] = useState<TicketReply[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string | number, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  const isClosed = ticket.status === 'closed';

  const fetchReplies = async () => {
    const { data } = await supabase
      .from('ticket_replies')
      .select('*')
      .eq('ticket_id', ticket.id)
      .order('created_at', { ascending: true });

    if (data) {
      setReplies(data);
    }
  };

  useEffect(() => {
    const markAsReadAndFetch = async () => {
      if (user) {
        await supabase
          .from('ticket_replies')
          .update({ is_read: true })
          .eq('ticket_id', ticket.id)
          .eq('is_read', false)
          .neq('sender_id', user.id);
      }
      fetchReplies();
    };

    markAsReadAndFetch();

    const channel = supabase
      .channel(`ticket_${ticket.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'ticket_replies',
        filter: `ticket_id=eq.${ticket.id}`
      }, (payload) => {
        const newReply = payload.new as TicketReply;
        setReplies(prev => {
          if (prev.some(r => r.id === newReply.id)) return prev;
          return [...prev, newReply];
        });

        if (payload.new.sender_id !== user?.id) {
          supabase.from('ticket_replies').update({ is_read: true }).eq('id', payload.new.id).then();
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'ticket_replies',
        filter: `ticket_id=eq.${ticket.id}`
      }, (payload) => {
        setReplies(prev => prev.map(r => r.id === payload.new.id ? payload.new as TicketReply : r));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticket.id, user?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [replies]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    let active = true;
    const resolveSignedUrls = async () => {
      const pending = replies.filter((r) => r.attachment_url && !signedUrls[r.id]);
      if (pending.length === 0) return;

      const updates: Record<string | number, string> = {};
      await Promise.all(
        pending.map(async (r) => {
          const path = extractStoragePath(r.attachment_url || '');
          if (!path) return;
          const { data } = await supabase.storage
            .from('support_attachments')
            .createSignedUrl(path, 3600);
          if (data?.signedUrl) {
            updates[r.id] = data.signedUrl;
          }
        })
      );

      if (active && Object.keys(updates).length > 0) {
        setSignedUrls((prev) => ({ ...prev, ...updates }));
      }
    };
    resolveSignedUrls();
    return () => {
      active = false;
    };
  }, [replies, signedUrls]);

  const isAdminViewing = isAdminUser(user, settings);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!ALLOWED_MIME_TO_EXT[file.type]) {
        alert("Sadece JPG, PNG veya WEBP görselleri yükleyebilirsiniz.");
        e.target.value = '';
        return;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        alert("Dosya boyutu en fazla 5MB olabilir.");
        e.target.value = '';
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !selectedFile) || !user || isClosed) return;

    setIsSending(true);
    let attachment_url = null;

    if (selectedFile) {
      const fileExt = ALLOWED_MIME_TO_EXT[selectedFile.type];
      if (!fileExt) {
        alert("Geçersiz dosya türü.");
        setIsSending(false);
        return;
      }
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `${ticket.id}/${fileName}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('support_attachments')
        .upload(filePath, selectedFile, { contentType: selectedFile.type });

      if (!uploadError && uploadData) {
        attachment_url = uploadData.path;
      } else {
        alert("Dosya yüklenemedi. Lütfen tekrar deneyin.");
        setIsSending(false);
        return;
      }
    }

    await supabase.from('ticket_replies').insert({
      ticket_id: ticket.id,
      user_id: ticket.user_id,
      sender_id: user.id,
      message: newMessage.trim() || (attachment_url ? '📷 Fotoğraf' : ''),
      attachment_url: attachment_url,
      is_read: false
    });

    await supabase.from('contact_messages').update({
      status: 'active_chat',
      is_read_by_admin: isAdminViewing ? true : false,
      is_read_by_user: isAdminViewing ? false : true
    }).eq('id', ticket.id);

    setNewMessage('');
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsSending(false);

    fetchReplies();
  };

  const handleCloseTicket = async () => {
    if (!window.confirm('Bu talebi kapatmak istediğinize emin misiniz? Tüm sohbet geçmişi ve fotoğraflar silinecektir.')) return;

    const { data: files } = await supabase.storage.from('support_attachments').list(ticket.id.toString());
    if (files && files.length > 0) {
      const paths = files.map(f => `${ticket.id}/${f.name}`);
      await supabase.storage.from('support_attachments').remove(paths);
    }

    await supabase.from('contact_messages').update({
      status: 'closed'
    }).eq('id', ticket.id);

    await supabase.from('ticket_replies').delete().eq('ticket_id', ticket.id);
    onCloseTicket();
  };

  return (
    <div className="bg-[#16191d] rounded-3xl shadow-2xl border border-base-300 flex flex-col h-[600px] overflow-hidden relative">
      <div className="bg-base-200/50 border-b border-base-300 p-4 flex justify-between items-center shrink-0">
        <div>
          <h3 className="text-white font-bold text-lg">{ticket.topic}</h3>
          <p className="text-xs text-base-content/60">Tarih: {new Date(ticket.created_at).toLocaleDateString('tr-TR')} • {ticket.status === 'closed' ? 'Kapatıldı' : 'Açık'}</p>
        </div>
        {!isClosed && (
          <button onClick={handleCloseTicket} className="btn btn-sm btn-outline text-red-400 hover:bg-red-900/20 hover:text-red-400 border-red-500/30">
            Talebi Kapat
          </button>
        )}
      </div>

      <div className="p-4 bg-[#1e2329] border-b border-base-300 shrink-0">
        <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-1 block">
          {isAdminViewing ? 'Kullanıcının İlk Mesajı' : 'Sizin İlk Mesajınız'}
        </span>
        <p className="text-sm text-base-content/80">{ticket.message}</p>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
        {isClosed ? (
          <div className="flex flex-col items-center justify-center h-full text-base-content/50 gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-success/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="font-medium text-center">Bu talep kapatıldı ve mesaj geçmişi silindi.</p>
          </div>
        ) : replies.length === 0 ? (
          <div className="flex items-center justify-center h-full text-base-content/50">
            <p className="text-sm text-center">
              {isAdminViewing ? 'Henüz yanıt vermediniz.' : 'Henüz bu talebe bir yanıt verilmedi. Yöneticinin yanıtı burada görünecektir.'}
            </p>
          </div>
        ) : (
          replies.map((reply) => {
            const isMe = reply.sender_id === user?.id;
            return (
              <div key={reply.id} className={`chat ${isMe ? 'chat-end' : 'chat-start'}`}>
                <div className="chat-header text-xs opacity-50 mb-1">
                  {isMe ? 'Siz' : (isAdminViewing ? ticket.name || 'Kullanıcı' : 'Yönetici (Vardiyo Destek)')}
                </div>
                <div className={`chat-bubble text-sm ${isMe ? 'chat-bubble-primary bg-indigo-600 text-white' : 'bg-base-200 text-base-content border border-indigo-500/30'} flex flex-col gap-2`}>
                  {reply.attachment_url && signedUrls[reply.id] && (
                    <a href={signedUrls[reply.id]} target="_blank" rel="noopener noreferrer">
                      <img src={signedUrls[reply.id]} alt="Ek" className="max-w-[200px] sm:max-w-[250px] rounded-lg cursor-pointer hover:opacity-90 transition-opacity" />
                    </a>
                  )}
                  {reply.message !== '📷 Fotoğraf' && <span>{reply.message}</span>}
                </div>
                <div className="chat-footer opacity-50 text-[10px] mt-1 flex gap-1 items-center">
                  {new Date(reply.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                  {isMe && (
                    <span className="ml-1">
                      {reply.is_read ? (
                        <span className="text-sky-400 italic">Görüldü</span>
                      ) : (
                        <span className="text-base-content/40 italic">İletildi</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {!isClosed && previewUrl && (
        <div className="p-3 bg-[#1e2329] border-t border-base-300 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={previewUrl} alt="Preview" className="h-16 w-16 object-cover rounded-lg border border-base-100 shadow-md" />
            <span className="text-sm text-base-content/80 font-medium">Fotoğraf eklendi</span>
          </div>
          <button type="button" onClick={() => { setSelectedFile(null); setPreviewUrl(null); }} className="btn btn-sm btn-circle btn-ghost text-red-400">✕</button>
        </div>
      )}

      {!isClosed && (
        <form onSubmit={handleSendMessage} className="p-3 bg-base-200/50 border-t border-base-300 shrink-0 flex gap-2 items-center">
          <label className="btn btn-circle btn-ghost text-base-content/60 hover:text-indigo-400 cursor-pointer">
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileChange} />
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </label>
          <input
            type="text"
            placeholder="Mesajınızı yazın..."
            className="input input-bordered w-full bg-base-100 focus:ring-2 focus:ring-indigo-500"
            value={newMessage}
            onChange={e => setNewMessage(e.target.value)}
          />
          <button type="submit" disabled={isSending || (!newMessage.trim() && !selectedFile)} className="btn bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-lg px-6">
            {isSending ? <span className="loading loading-spinner loading-sm"></span> : 'Gönder'}
          </button>
        </form>
      )}
    </div>
  );
}
