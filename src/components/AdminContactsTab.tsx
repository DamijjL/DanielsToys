import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  ExternalLink,
  Instagram,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Send,
  Share2,
  Trash2,
  Youtube,
} from 'lucide-react';
import { saveStoreSettingsAdmin } from '../lib/firestoreService';
import {
  buildWhatsAppUrl,
  countConfiguredContactsAndSocials,
  extractSocialDisplay,
  formatWhatsAppDisplay,
  isSafeHttpsUrl,
  normalizeEcuadorWhatsAppDigits,
  normalizeSocialUrl,
  sanitizePhoneForHref,
} from '../lib/whatsapp';
import { BLUEPRINT_LIMITS, type StoreSettings } from '../types/store';

interface AdminContactsTabProps {
  storeSettings: StoreSettings;
  onStoreSettingsUpdated: (next: StoreSettings) => void;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117l11.966 15.644Z" />
    </svg>
  );
}

export function AdminContactsTab({
  storeSettings,
  onStoreSettingsUpdated,
  onFlash,
  onError,
}: AdminContactsTabProps) {
  const [ownerName, setOwnerName] = useState(storeSettings.ownerName);
  const [whatsappPhone, setWhatsappPhone] = useState(storeSettings.whatsappPhone);
  const [secondaryPhone, setSecondaryPhone] = useState(storeSettings.secondaryPhone);
  const [contactEmail, setContactEmail] = useState(storeSettings.contactEmail);
  const [locationText, setLocationText] = useState(storeSettings.locationText);
  const [scheduleText, setScheduleText] = useState(storeSettings.scheduleText);

  const [instagramUrl, setInstagramUrl] = useState(storeSettings.instagramUrl);
  const [tiktokUrl, setTiktokUrl] = useState(storeSettings.tiktokUrl);
  const [facebookUrl, setFacebookUrl] = useState(storeSettings.facebookUrl);
  const [youtubeUrl, setYoutubeUrl] = useState(storeSettings.youtubeUrl);
  const [xUrl, setXUrl] = useState(storeSettings.xUrl);
  const [telegramUrl, setTelegramUrl] = useState(storeSettings.telegramUrl);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setOwnerName(storeSettings.ownerName);
    setWhatsappPhone(storeSettings.whatsappPhone);
    setSecondaryPhone(storeSettings.secondaryPhone);
    setContactEmail(storeSettings.contactEmail);
    setLocationText(storeSettings.locationText);
    setScheduleText(storeSettings.scheduleText);
    setInstagramUrl(storeSettings.instagramUrl);
    setTiktokUrl(storeSettings.tiktokUrl);
    setFacebookUrl(storeSettings.facebookUrl);
    setYoutubeUrl(storeSettings.youtubeUrl);
    setXUrl(storeSettings.xUrl);
    setTelegramUrl(storeSettings.telegramUrl);
  }, [storeSettings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      const saved = await saveStoreSettingsAdmin({
        ownerName,
        whatsappPhone,
        contactEmail,
        reservationNote: storeSettings.reservationNote,
        demoMode: storeSettings.demoMode,
        secondaryPhone,
        instagramUrl,
        tiktokUrl,
        facebookUrl,
        youtubeUrl,
        xUrl,
        telegramUrl,
        locationText,
        scheduleText,
      });
      onStoreSettingsUpdated(saved);
      onFlash('Contactos y redes guardados. El botón flotante ya muestra los cambios.');
    } catch (err) {
      onError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudieron guardar los contactos y redes.',
      );
    } finally {
      setSaving(false);
    }
  };

  const tryNormalizePreview = (
    platform: 'instagram' | 'tiktok' | 'facebook' | 'youtube' | 'x' | 'telegram',
    val: string,
  ): string => {
    try {
      return normalizeSocialUrl(platform, val);
    } catch {
      return '';
    }
  };

  const previewWaDigits = normalizeEcuadorWhatsAppDigits(whatsappPhone);
  const previewWaDisplay = formatWhatsAppDisplay(whatsappPhone);
  const previewWaUrl = buildWhatsAppUrl(
    previewWaDigits,
    `Hola ${ownerName || 'Daniels Toys'}, quiero consultar sobre una figura.`,
  );
  const previewSecTel = sanitizePhoneForHref(secondaryPhone);

  const previewSocials = [
    {
      label: 'Instagram',
      url: tryNormalizePreview('instagram', instagramUrl),
      icon: Instagram,
      color: 'text-[#ff6cb8] bg-[#2a1030] border-[#d90b74]/50',
    },
    {
      label: 'TikTok',
      url: tryNormalizePreview('tiktok', tiktokUrl),
      icon: TikTokIcon,
      color: 'text-[#7dd8ff] bg-[#082640] border-[#38bdf8]/45',
    },
    {
      label: 'Facebook',
      url: tryNormalizePreview('facebook', facebookUrl),
      icon: FacebookIcon,
      color: 'text-[#93c5fd] bg-[#0b2a61] border-[#3b82f6]/50',
    },
    {
      label: 'YouTube',
      url: tryNormalizePreview('youtube', youtubeUrl),
      icon: Youtube,
      color: 'text-[#ff9c9c] bg-[#36131c] border-[#ef4444]/50',
    },
    {
      label: 'X / Twitter',
      url: tryNormalizePreview('x', xUrl),
      icon: XIcon,
      color: 'text-[#e2e8f0] bg-[#111827] border-[#475569]/60',
    },
    {
      label: 'Telegram',
      url: tryNormalizePreview('telegram', telegramUrl),
      icon: Send,
      color: 'text-[#5cd1ff] bg-[#082a49] border-[#0ea5e9]/50',
    },
  ].filter((item) => isSafeHttpsUrl(item.url));

  const savedActiveCount = countConfiguredContactsAndSocials(storeSettings);

  return (
    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-8 bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div className="border-b border-[#1e4fa8] pb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#eef7ff] flex items-center gap-2">
              <Share2 className="w-5 h-5 text-[#ff5cae]" />
              <span>Contactos y redes sociales</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#a1d0f8] mt-1">
              Todo lo que configures aquí aparecerá al instante en el <strong className="text-[#eef7ff]">icono flotante</strong> de la tienda. Puedes pegar enlaces completos (<span className="font-mono text-[#7dd8ff]">https://...</span>) o solo el <span className="font-mono text-[#7dd8ff]">@usuario</span>.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#5cd1ff] tabular-nums whitespace-nowrap">
            {savedActiveCount} {savedActiveCount === 1 ? 'canal activo' : 'canales activos'}
          </span>
        </div>

        {/* Direct contacts */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5cd1ff]">
            Contacto directo
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                Nombre de tienda o dueño *
              </label>
              <input
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.ownerNameMin}
                maxLength={BLUEPRINT_LIMITS.ownerNameMax}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ej. Daniels Toys"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                WhatsApp (Ecuador)
              </label>
              <input
                type="tel"
                maxLength={25}
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="Ej. 0991234567"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
              />
              {previewWaDigits.length >= 8 && (
                <p className="mt-1 text-[11px] text-[#7ef0a6] tabular-nums">
                  Enlace: {previewWaDisplay}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                Teléfono para llamadas (opcional)
              </label>
              <input
                type="tel"
                maxLength={BLUEPRINT_LIMITS.secondaryPhoneMax}
                value={secondaryPhone}
                onChange={(e) => setSecondaryPhone(e.target.value)}
                placeholder="Ej. +593 99 123 4567"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                maxLength={200}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="ventas@danielstoys.com"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                Ciudad o punto de entrega
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.locationTextMax}
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder="Ej. Quito · Envíos a todo Ecuador"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4efff] mb-1">
                Horario de atención
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.scheduleTextMax}
                value={scheduleText}
                onChange={(e) => setScheduleText(e.target.value)}
                placeholder="Ej. Lun a Vie 9:00 – 18:00"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
              />
            </div>
          </div>
        </div>

        {/* Social Networks */}
        <div className="space-y-4 pt-2 border-t border-[#1e4fa8]">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#ff5cae]">
            Redes sociales
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SocialField
              label="Instagram"
              placeholder="@danielstoys o https://instagram.com/..."
              value={instagramUrl}
              onChange={setInstagramUrl}
              icon={<Instagram className="w-4 h-4 text-[#ff6cb8]" />}
            />
            <SocialField
              label="TikTok"
              placeholder="@danielstoys o https://tiktok.com/@..."
              value={tiktokUrl}
              onChange={setTiktokUrl}
              icon={<TikTokIcon className="w-4 h-4 text-[#7dd8ff]" />}
            />
            <SocialField
              label="Facebook"
              placeholder="danielstoys o https://facebook.com/..."
              value={facebookUrl}
              onChange={setFacebookUrl}
              icon={<FacebookIcon className="w-4 h-4 text-[#93c5fd]" />}
            />
            <SocialField
              label="YouTube"
              placeholder="@danielstoys o https://youtube.com/@..."
              value={youtubeUrl}
              onChange={setYoutubeUrl}
              icon={<Youtube className="w-4 h-4 text-[#ff8f8f]" />}
            />
            <SocialField
              label="X (Twitter)"
              placeholder="@danielstoys o https://x.com/..."
              value={xUrl}
              onChange={setXUrl}
              icon={<XIcon className="w-4 h-4 text-[#e2e8f0]" />}
            />
            <SocialField
              label="Telegram"
              placeholder="@danielstoys o https://t.me/..."
              value={telegramUrl}
              onChange={setTelegramUrl}
              icon={<Send className="w-4 h-4 text-[#5cd1ff]" />}
            />
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-[#1e4fa8]">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold cursor-pointer disabled:opacity-60 shadow-sm shadow-[#d90b74]/35"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'Guardando...' : 'Guardar contactos y redes'}</span>
          </button>
        </div>
      </form>

      {/* Live Preview of the Floating Widget */}
      <aside className="lg:col-span-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#5cd1ff]">
          Vista previa del panel flotante
        </p>
        <div className="rounded-2xl border border-[#2e84f0]/60 bg-[#082152] shadow-2xl overflow-hidden">
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#0c3070] via-[#134285] to-[#0c3070] border-b border-[#ff45a2]/45">
            <p className="font-display font-bold text-base text-[#eef7ff]">
              {ownerName.trim() || 'Daniels Toys'}
            </p>
            <p className="text-[11px] text-[#a6d2fa]">
              Contáctanos y síguenos en nuestras redes
            </p>
          </div>

          <div className="p-4 space-y-3">
            {previewWaUrl && (
              <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0b4a3f] border border-[#1f8a73] text-[#d1fae5]">
                <MessageCircle className="w-4 h-4 text-[#7ef0a6] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold">WhatsApp</p>
                  <p className="text-[11px] text-[#9bf5d1] truncate tabular-nums">
                    {previewWaDisplay}
                  </p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </div>
            )}

            {previewSecTel.length >= 7 && (
              <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0c2d6e] border border-[#2864c4] text-[#eef7ff]">
                <Phone className="w-4 h-4 text-[#5cd1ff] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">Teléfono</p>
                  <p className="text-[11px] text-[#a6d2fa] truncate tabular-nums">
                    {secondaryPhone}
                  </p>
                </div>
              </div>
            )}

            {contactEmail.trim() && (
              <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#0c2d6e] border border-[#2864c4] text-[#eef7ff]">
                <Mail className="w-4 h-4 text-[#5cd1ff] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">Correo</p>
                  <p className="text-[11px] text-[#a6d2fa] truncate">{contactEmail}</p>
                </div>
              </div>
            )}

            {previewSocials.length > 0 && (
              <div className="pt-2 border-t border-[#1e4fa8] grid grid-cols-2 gap-2">
                {previewSocials.map((s) => {
                  const Icon = s.icon;
                  return (
                    <div
                      key={s.label}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold ${s.color}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate leading-tight">{s.label}</p>
                        <p className="text-[10px] opacity-80 truncate">
                          {extractSocialDisplay(s.url)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!previewWaUrl &&
              previewSecTel.length < 7 &&
              !contactEmail.trim() &&
              previewSocials.length === 0 && (
                <p className="text-xs text-[#96c9f7] py-4 text-center">
                  Agrega al menos un contacto o red social para verlo aquí.
                </p>
              )}

            {(locationText.trim() || scheduleText.trim()) && (
              <div className="pt-2 border-t border-[#1e4fa8] space-y-1.5 text-[11px] text-[#b0d9ff]">
                {locationText.trim() && (
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#ff5cae] shrink-0 mt-0.5" />
                    <span>{locationText}</span>
                  </p>
                )}
                {scheduleText.trim() && (
                  <p className="flex items-start gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#5cd1ff] shrink-0 mt-0.5" />
                    <span>{scheduleText}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        <p className="text-[11px] text-[#96c9f7]">
          Los visitantes ven el botón flotante en la esquina inferior derecha de todas las páginas.
        </p>
      </aside>
    </div>
  );
}

interface SocialFieldProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  icon: React.ReactNode;
}

function SocialField({ label, placeholder, value, onChange, icon }: SocialFieldProps) {
  return (
    <div>
      <label className="flex items-center justify-between text-xs font-medium text-[#d4efff] mb-1">
        <span className="inline-flex items-center gap-1.5">
          {icon}
          <span>{label}</span>
        </span>
        {value.trim() && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Limpiar ${label}`}
            className="text-[11px] text-[#96c9f7] hover:text-[#ff8f8f] inline-flex items-center gap-0.5 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Quitar</span>
          </button>
        )}
      </label>
      <input
        type="text"
        maxLength={BLUEPRINT_LIMITS.socialUrlMax}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
      />
    </div>
  );
}
