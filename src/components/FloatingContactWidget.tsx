import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Settings2,
  X,
  Youtube,
} from 'lucide-react';
import {
  buildWhatsAppUrl,
  extractSocialDisplay,
  formatWhatsAppDisplay,
  isSafeHttpsUrl,
  normalizeEcuadorWhatsAppDigits,
  sanitizePhoneForHref,
} from '../lib/whatsapp';
import type { StoreSettings } from '../types/store';

interface FloatingContactWidgetProps {
  storeSettings: StoreSettings;
  isAdmin: boolean;
  onOpenAdminContacts: () => void;
  hidden?: boolean;
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117l11.966 15.644Z" />
    </svg>
  );
}

export function FloatingContactWidget({
  storeSettings,
  isAdmin,
  onOpenAdminContacts,
  hidden = false,
}: FloatingContactWidgetProps) {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  if (hidden) return null;

  const waDigits = normalizeEcuadorWhatsAppDigits(storeSettings.whatsappPhone);
  const waDisplay = formatWhatsAppDisplay(storeSettings.whatsappPhone);
  const waUrl = buildWhatsAppUrl(
    waDigits,
    `Hola ${storeSettings.ownerName}, quiero consultar sobre una figura de Daniels Toys.`,
  );
  const telDigits = sanitizePhoneForHref(storeSettings.secondaryPhone);
  const email = storeSettings.contactEmail.trim();

  const socials = [
    {
      id: 'instagram',
      label: 'Instagram',
      url: storeSettings.instagramUrl,
      icon: Instagram,
      cardClass: 'bg-[#2a1030] hover:bg-[#3d1747] border-[#d90b74]/55 text-[#ff87c6]',
    },
    {
      id: 'tiktok',
      label: 'TikTok',
      url: storeSettings.tiktokUrl,
      icon: TikTokIcon,
      cardClass: 'bg-[#082640] hover:bg-[#0d3559] border-[#38bdf8]/50 text-[#7dd8ff]',
    },
    {
      id: 'facebook',
      label: 'Facebook',
      url: storeSettings.facebookUrl,
      icon: FacebookIcon,
      cardClass: 'bg-[#0b2a61] hover:bg-[#123d8a] border-[#3b82f6]/55 text-[#93c5fd]',
    },
    {
      id: 'youtube',
      label: 'YouTube',
      url: storeSettings.youtubeUrl,
      icon: Youtube,
      cardClass: 'bg-[#36131c] hover:bg-[#4a1a27] border-[#ef4444]/55 text-[#ff9c9c]',
    },
    {
      id: 'x',
      label: 'X',
      url: storeSettings.xUrl,
      icon: XIcon,
      cardClass: 'bg-[#111827] hover:bg-[#1e293b] border-[#475569]/65 text-[#e2e8f0]',
    },
    {
      id: 'telegram',
      label: 'Telegram',
      url: storeSettings.telegramUrl,
      icon: Send,
      cardClass: 'bg-[#082a49] hover:bg-[#0c3a63] border-[#0ea5e9]/55 text-[#5cd1ff]',
    },
  ].filter((item) => isSafeHttpsUrl(item.url));

  const hasAny = Boolean(waUrl || telDigits.length >= 7 || email || socials.length > 0);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed right-3 sm:right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 z-40 flex flex-col items-end gap-3"
    >
      {open && (
        <div
          role="dialog"
          aria-label="Contactos y redes sociales"
          className="w-[min(90vw,340px)] rounded-2xl border border-[#2e84f0]/65 bg-[#082152] shadow-2xl shadow-black/50 overflow-hidden"
        >
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#0c3070] via-[#134285] to-[#0c3070] border-b border-[#ff45a2]/45 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-[#eef7ff] truncate">
                {storeSettings.ownerName}
              </h2>
              <p className="text-[11px] text-[#a6d2fa]">
                Contactos y redes oficiales
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar contactos y redes"
              className="w-7 h-7 rounded-lg bg-[#061c45]/70 hover:bg-[#1558d6] text-[#cfeaff] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-2.5 max-h-[min(65vh,calc(100dvh-10rem))] overflow-y-auto">
            {waUrl && (
              <div className="flex items-stretch gap-1.5">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0b4a3f] hover:bg-[#106354] border border-[#1f8a73] text-[#d1fae5] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#7ef0a6] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold leading-tight">WhatsApp</p>
                    <p className="text-[11px] text-[#9bf5d1] truncate tabular-nums">
                      {waDisplay}
                    </p>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy('wa', waDisplay)}
                  aria-label="Copiar número de WhatsApp"
                  title="Copiar número"
                  className="w-10 rounded-xl bg-[#0b4a3f]/75 hover:bg-[#106354] border border-[#1f8a73] text-[#9bf5d1] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedKey === 'wa' ? (
                    <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            {telDigits.length >= 7 && (
              <div className="flex items-stretch gap-1.5">
                <a
                  href={`tel:${telDigits}`}
                  className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0c2d6e] hover:bg-[#144091] border border-[#2864c4] text-[#eef7ff] transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#5cd1ff] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-tight">Teléfono</p>
                    <p className="text-[11px] text-[#a6d2fa] truncate tabular-nums">
                      {storeSettings.secondaryPhone}
                    </p>
                  </div>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy('tel', storeSettings.secondaryPhone)}
                  aria-label="Copiar teléfono"
                  title="Copiar teléfono"
                  className="w-10 rounded-xl bg-[#0c2d6e] hover:bg-[#144091] border border-[#2864c4] text-[#a6d2fa] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedKey === 'tel' ? (
                    <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            {email && (
              <div className="flex items-stretch gap-1.5">
                <a
                  href={`mailto:${email}`}
                  className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0c2d6e] hover:bg-[#144091] border border-[#2864c4] text-[#eef7ff] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#5cd1ff] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-tight">Correo</p>
                    <p className="text-[11px] text-[#a6d2fa] truncate">{email}</p>
                  </div>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy('email', email)}
                  aria-label="Copiar correo"
                  title="Copiar correo"
                  className="w-10 rounded-xl bg-[#0c2d6e] hover:bg-[#144091] border border-[#2864c4] text-[#a6d2fa] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedKey === 'email' ? (
                    <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            {socials.length > 0 && (
              <div className="pt-2.5 border-t border-[#1e4fa8]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#96c9f7] mb-2">
                  Síguenos
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {socials.map((s) => {
                    const Icon = s.icon;
                    return (
                      <a
                        key={s.id}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${s.cardClass}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate leading-tight">{s.label}</p>
                          <p className="text-[10px] opacity-80 truncate">
                            {extractSocialDisplay(s.url)}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {!hasAny && (
              <p className="text-xs text-[#a6d2fa] text-center py-4 leading-relaxed">
                Pronto publicaremos nuestros canales de contacto y redes sociales.
              </p>
            )}

            {(storeSettings.locationText || storeSettings.scheduleText) && (
              <div className="pt-2.5 border-t border-[#1e4fa8] space-y-1.5 text-[11px] text-[#b0d9ff]">
                {storeSettings.locationText && (
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#ff5cae] shrink-0 mt-0.5" />
                    <span>{storeSettings.locationText}</span>
                  </p>
                )}
                {storeSettings.scheduleText && (
                  <p className="flex items-start gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#5cd1ff] shrink-0 mt-0.5" />
                    <span>{storeSettings.scheduleText}</span>
                  </p>
                )}
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAdminContacts();
                }}
                className="w-full mt-1 h-9 rounded-lg border border-[#2e84f0]/60 bg-[#061c45] hover:bg-[#123c8a] text-xs font-semibold text-[#7dd8ff] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Editar contactos y redes</span>
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Cerrar contactos y redes' : 'Abrir contactos y redes'}
        title="Contactos y redes"
        className={`group w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer ring-2 ${
          open
            ? 'bg-[#1558d6] text-white ring-[#5cd1ff] shadow-[#1558d6]/40 scale-95'
            : 'bg-[#d90b74] hover:bg-[#f01c88] text-white ring-[#ff87c6]/70 shadow-[#d90b74]/45 hover:scale-105'
        }`}
      >
        {open ? (
          <X className="w-6 h-6" />
        ) : (
          <MessageCircle className="w-6 h-6 transition-transform group-hover:scale-110" />
        )}
      </button>
    </div>
  );
}
