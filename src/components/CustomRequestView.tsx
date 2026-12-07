import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  LogIn,
  MessageCircle,
  PackageSearch,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { PROTECTOR_SURCHARGE_MXN } from '../data/catalog';
import type { CreateCustomRequestInput } from '../lib/firestoreService';
import {
  CUSTOM_REQUEST_STATUS_META,
  CUSTOM_REQUEST_TIMELINE_STEPS,
  EDITION_PREFERENCE_META,
  formatDateTimeEs,
  formatMxn,
} from '../lib/shipping';
import {
  buildCustomRequestWhatsAppMessage,
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
} from '../lib/whatsapp';
import {
  BLUEPRINT_LIMITS,
  type CustomRequest,
  type EditionPreference,
  type ShippingAddress,
  type StoreSettings,
} from '../types/store';

interface CustomRequestViewProps {
  user: User | null;
  savedAddress: ShippingAddress | null;
  requests: CustomRequest[];
  loading: boolean;
  initialQuery?: string;
  onRefresh: () => void;
  onSignIn: () => Promise<void>;
  onCreateRequest: (input: CreateCustomRequestInput) => Promise<CustomRequest>;
  onApproveRequest: (requestId: string) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
  storeSettings: StoreSettings;
}

const POPULAR_BRANDS = [
  'S.H.Figuarts',
  'Banpresto',
  'Good Smile / Nendoroid',
  'Figma',
  'Pop Up Parade',
  'Kotobukiya',
  'Ichiban Kuji',
];

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function CustomRequestView({
  user,
  savedAddress,
  requests,
  loading,
  initialQuery = '',
  onRefresh,
  onSignIn,
  onCreateRequest,
  onApproveRequest,
  onCancelRequest,
  storeSettings,
}: CustomRequestViewProps) {
  const [subTab, setSubTab] = useState<'new' | 'list'>('new');

  // Form state (preserved if user signs in mid-form)
  const [characterName, setCharacterName] = useState(initialQuery);
  const [animeSeries, setAnimeSeries] = useState('');
  const [brandLine, setBrandLine] = useState('');
  const [scaleOrSize, setScaleOrSize] = useState('');
  const [editionPreference, setEditionPreference] = useState<EditionPreference>('cualquiera');
  const [wantProtector, setWantProtector] = useState(false);
  const [maxBudget, setMaxBudget] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [notes, setNotes] = useState('');

  // Contact state (Ecuador)
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [justCreated, setJustCreated] = useState<CustomRequest | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setCharacterName(initialQuery);
      setSubTab('new');
    }
  }, [initialQuery]);

  useEffect(() => {
    if (!user) return;
    setContactName((prev) => prev || savedAddress?.recipientName || user.displayName || '');
    setPhone((prev) => prev || savedAddress?.phone || '');
    setCity((prev) => prev || savedAddress?.city || '');
    setProvince((prev) => prev || savedAddress?.state || '');
  }, [user, savedAddress]);

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedCode(text);
    window.setTimeout(() => setCopiedCode(null), 1500);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      setErrorMsg('Inicia sesión con Google para enviar y dar seguimiento a tu solicitud.');
      return;
    }

    const parsedBudget = maxBudget.trim() === '' ? 0 : Number(maxBudget);
    if (Number.isNaN(parsedBudget) || parsedBudget < 0 || parsedBudget > 50000) {
      setErrorMsg('Ingresa un presupuesto máximo válido en USD (o déjalo vacío).');
      return;
    }

    const trimmedUrl = referenceUrl.trim();
    if (trimmedUrl && (!isSafeHttpUrl(trimmedUrl) || /\s/.test(trimmedUrl))) {
      setErrorMsg('El enlace de referencia debe empezar con https:// o http:// y no contener espacios.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onCreateRequest({
        characterName,
        animeSeries,
        brandLine,
        scaleOrSize,
        editionPreference,
        wantProtector,
        maxBudgetUsd: parsedBudget,
        quantity,
        referenceUrl: trimmedUrl,
        notes,
        contactName,
        phone,
        city,
        province,
      });

      setJustCreated(created);
      setCharacterName('');
      setAnimeSeries('');
      setBrandLine('');
      setScaleOrSize('');
      setEditionPreference('cualquiera');
      setWantProtector(false);
      setMaxBudget('');
      setQuantity(1);
      setReferenceUrl('');
      setNotes('');
      setSubTab('list');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos registrar tu solicitud. Intenta nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      await onApproveRequest(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (id: string) => {
    setBusyId(id);
    try {
      await onCancelRequest(id);
      setConfirmCancelId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1f4794]">
        <div>
          <p className="text-xs font-semibold text-[#6cc4ff] tracking-wide mb-1.5">
            Importación directa para todo Ecuador
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#e8f4ff] tracking-tight">
            Figuras bajo pedido
          </h1>
          <p className="text-sm text-[#a6c8f0] mt-2 max-w-2xl leading-relaxed">
            ¿Buscas una figura específica, preventa o edición difícil de conseguir? Envíanos los datos y te enviamos una cotización sin compromiso en USD.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-1 rounded-lg bg-[#0d2c69] border border-[#224e9e]">
            <button
              type="button"
              onClick={() => setSubTab('new')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'new'
                  ? 'bg-[#1761db] text-[#e8f4ff]'
                  : 'text-[#a6c8f0] hover:text-[#e8f4ff]'
              }`}
            >
              Nueva solicitud
            </button>
            <button
              type="button"
              onClick={() => setSubTab('list')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                subTab === 'list'
                  ? 'bg-[#1761db] text-[#e8f4ff]'
                  : 'text-[#a6c8f0] hover:text-[#e8f4ff]'
              }`}
            >
              Mis solicitudes ({requests.length})
            </button>
          </div>
          {subTab === 'list' && user && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Actualizar solicitudes"
              className="w-10 h-10 rounded-lg border border-[#2a5ab3] bg-[#0c2861] hover:bg-[#143a85] flex items-center justify-center text-[#e8f4ff] cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {subTab === 'new' ? (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Request Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-8 bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#e8f4ff]">
                1. Datos de la figura
              </h2>
              <p className="text-xs text-[#98c0eb] mt-0.5">
                Mientras más detalles nos des, más exacta y rápida será la cotización.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="req-character"
                  className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                >
                  Personaje o nombre de figura *
                </label>
                <input
                  id="req-character"
                  type="text"
                  required
                  minLength={BLUEPRINT_LIMITS.requestCharacterMin}
                  maxLength={BLUEPRINT_LIMITS.requestCharacterMax}
                  value={characterName}
                  onChange={(e) => setCharacterName(e.target.value)}
                  placeholder="Ej. Satoru Gojo Hollow Purple"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                />
              </div>

              <div>
                <label
                  htmlFor="req-series"
                  className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                >
                  Anime, manga o juego *
                </label>
                <input
                  id="req-series"
                  type="text"
                  required
                  minLength={BLUEPRINT_LIMITS.requestSeriesMin}
                  maxLength={BLUEPRINT_LIMITS.requestSeriesMax}
                  value={animeSeries}
                  onChange={(e) => setAnimeSeries(e.target.value)}
                  placeholder="Ej. Jujutsu Kaisen / One Piece"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="req-brand"
                  className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                >
                  Marca o línea (opcional)
                </label>
                <input
                  id="req-brand"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.requestBrandMax}
                  value={brandLine}
                  onChange={(e) => setBrandLine(e.target.value)}
                  placeholder="Ej. S.H.Figuarts, Banpresto, Nendoroid"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {POPULAR_BRANDS.map((brand) => (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => setBrandLine(brand)}
                      className={`px-2 py-1 rounded text-[11px] border transition-colors cursor-pointer ${
                        brandLine === brand
                          ? 'bg-[#1761db] border-[#6cc4ff] text-[#e8f4ff]'
                          : 'bg-[#082054] border-[#254f9e] text-[#9ec2ec] hover:text-[#e8f4ff] hover:border-[#4b85db]'
                      }`}
                    >
                      {brand}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="req-scale"
                    className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                  >
                    Escala o altura aprox. (opcional)
                  </label>
                  <input
                    id="req-scale"
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.requestScaleMax}
                    value={scaleOrSize}
                    onChange={(e) => setScaleOrSize(e.target.value)}
                    placeholder="Ej. Escala 1/7 · 22 cm"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="req-budget"
                      className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                    >
                      Presupuesto USD
                    </label>
                    <input
                      id="req-budget"
                      type="number"
                      min={0}
                      max={50000}
                      step="0.01"
                      value={maxBudget}
                      onChange={(e) => setMaxBudget(e.target.value)}
                      placeholder="Opcional"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm tabular-nums text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="req-qty"
                      className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                    >
                      Cantidad *
                    </label>
                    <input
                      id="req-qty"
                      type="number"
                      required
                      min={1}
                      max={BLUEPRINT_LIMITS.requestMaxQty}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(
                          Math.min(
                            BLUEPRINT_LIMITS.requestMaxQty,
                            Math.max(1, Math.floor(Number(e.target.value) || 1)),
                          ),
                        )
                      }
                      className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm tabular-nums text-[#e8f4ff] focus:outline-none focus:border-[#6cc4ff]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Edition Preference */}
            <div>
              <span className="block text-xs font-medium text-[#cbe3fc] mb-2">
                Preferencia de edición
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(Object.keys(EDITION_PREFERENCE_META) as EditionPreference[]).map((key) => {
                  const meta = EDITION_PREFERENCE_META[key];
                  const active = editionPreference === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEditionPreference(key)}
                      aria-pressed={active}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#123780] border-[#6cc4ff] text-[#e8f4ff]'
                          : 'bg-[#082054] border-[#254f9e] text-[#bdd8f8] hover:border-[#4b85db]'
                      }`}
                    >
                      <span className="block text-xs font-semibold">{meta.label}</span>
                      <span className="block text-[11px] text-[#98c0eb] mt-1 leading-snug">
                        {meta.detail}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Protector & Reference URL */}
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="req-url"
                  className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                >
                  Enlace de referencia (opcional)
                </label>
                <input
                  id="req-url"
                  type="url"
                  maxLength={BLUEPRINT_LIMITS.requestUrlMax}
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://myfigurecollection.net/... o enlace de imagen"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                />
              </div>

              <div>
                <label
                  htmlFor="req-notes"
                  className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                >
                  Detalles adicionales (opcional)
                </label>
                <textarea
                  id="req-notes"
                  rows={3}
                  maxLength={BLUEPRINT_LIMITS.requestNotesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Pose específica, año de lanzamiento, si necesitas caja en estado mint o fecha límite para regalo."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff] resize-y"
                />
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#082054] border border-[#254f9e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={wantProtector}
                  onChange={(e) => setWantProtector(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#4fb7ff] cursor-pointer"
                />
                <span className="text-xs text-[#cbe3fc] leading-relaxed">
                  <strong className="text-[#e8f4ff]">Incluir protector acrílico a medida</strong>{' '}
                  (aprox. +{formatMxn(PROTECTOR_SURCHARGE_MXN)} según tamaño de caja).
                </span>
              </label>
            </div>

            {/* Contact Info (Ecuador) */}
            <div className="pt-5 border-t border-[#1f4794] space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#e8f4ff]">
                  2. Tus datos de contacto en Ecuador
                </h2>
                <p className="text-xs text-[#98c0eb] mt-0.5">
                  Usaremos estos datos únicamente para enviarte la cotización y calcular el envío a tu ciudad.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="req-contact"
                    className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                  >
                    Nombre completo *
                  </label>
                  <input
                    id="req-contact"
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.recipientNameMin}
                    maxLength={BLUEPRINT_LIMITS.recipientNameMax}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Tu nombre y apellido"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-phone"
                    className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                  >
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    id="req-phone"
                    type="tel"
                    required
                    minLength={BLUEPRINT_LIMITS.phoneMin}
                    maxLength={BLUEPRINT_LIMITS.phoneMax}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="099 123 4567"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-city"
                    className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                  >
                    Ciudad *
                  </label>
                  <input
                    id="req-city"
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.cityMin}
                    maxLength={BLUEPRINT_LIMITS.cityMax}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Quito, Guayaquil, Cuenca..."
                    className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-province"
                    className="block text-xs font-medium text-[#cbe3fc] mb-1.5"
                  >
                    Provincia *
                  </label>
                  <input
                    id="req-province"
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.stateMin}
                    maxLength={BLUEPRINT_LIMITS.stateMax}
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    placeholder="Pichincha, Guayas, Azuay..."
                    className="w-full h-11 px-3.5 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f98c9] focus:outline-none focus:border-[#6cc4ff]"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="px-4 py-3 rounded-lg bg-[#3b1526] border border-[#963653] text-xs text-[#ffb3c6]"
              >
                {errorMsg}
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {user ? (
                <>
                  <p className="text-xs text-[#98c0eb]">
                    Cotizar es gratis y sin compromiso.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] disabled:opacity-60 text-[#041438] text-sm font-bold transition-colors cursor-pointer min-h-[48px]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Enviando solicitud...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Solicitar cotización</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="w-full p-4 rounded-lg bg-[#082054] border border-[#2956a8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[#cbe3fc] leading-relaxed">
                    Conecta tu cuenta de Google para guardar tu solicitud en Firebase y recibir tu cotización aquí mismo. No perderás lo que escribiste.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Continuar con Google</span>
                  </button>
                </div>
              )}
            </div>
          </form>

          {/* How it works sidebar */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 space-y-5">
              <h2 className="font-display text-base font-bold text-[#e8f4ff]">
                ¿Cómo funciona bajo pedido?
              </h2>
              <ol className="space-y-4 text-xs text-[#a8caf0] leading-relaxed">
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-[#6cc4ff] shrink-0 mt-0.5">
                    01
                  </span>
                  <div>
                    <strong className="block text-[#e8f4ff] mb-0.5">Envías tu solicitud</strong>
                    Indicas personaje, anime y, si tienes, marca o enlace de referencia.
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-[#6cc4ff] shrink-0 mt-0.5">
                    02
                  </span>
                  <div>
                    <strong className="block text-[#e8f4ff] mb-0.5">Cotizamos en 24–48 h</strong>
                    Verificamos stock en Japón/EE.UU. y te damos el precio final en USD más el tiempo estimado.
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-[#6cc4ff] shrink-0 mt-0.5">
                    03
                  </span>
                  <div>
                    <strong className="block text-[#e8f4ff] mb-0.5">Apruebas y reservamos</strong>
                    Si aceptas, apruebas desde &ldquo;Mis solicitudes&rdquo; y coordinamos el abono por transferencia o Deuna!.
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-[#6cc4ff] shrink-0 mt-0.5">
                    04
                  </span>
                  <div>
                    <strong className="block text-[#e8f4ff] mb-0.5">Llega a tu provincia</strong>
                    Revisamos la caja al llegar a Ecuador y la despachamos con doble protección.
                  </div>
                </li>
              </ol>
            </div>

            <div className="bg-[#082054] border border-[#1f4794] rounded-xl p-5 space-y-3 text-xs text-[#9ec2ec]">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#e8f4ff]">Tiempos habituales:</strong> entre 2 y 5 semanas según origen (EE.UU. o Japón).
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#e8f4ff]">Garantía de originalidad:</strong> solo importamos piezas con licencia oficial en caja sellada.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#e8f4ff]">Sin costo por cotizar:</strong> puedes cancelar libremente antes de aprobar la importación.
                </span>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* User's Requests List */
        <div className="mt-8 space-y-5">
          {justCreated && (() => {
            const ownerWaUrl = buildWhatsAppUrl(
              storeSettings.whatsappPhone,
              buildCustomRequestWhatsAppMessage({
                requestCode: justCreated.requestCode,
                characterName: justCreated.characterName,
                animeSeries: justCreated.animeSeries,
                quantity: justCreated.quantity,
                contactName: justCreated.contactName,
              }),
            );
            const formattedPhone = formatWhatsAppDisplay(storeSettings.whatsappPhone);
            return (
              <div className="bg-[#0b3a36] border border-[#1f7a68] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#7ef0a6] shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-[#e8f4ff] space-y-2">
                    <div>
                      <p className="font-semibold">
                        ¡Solicitud enviada! Código{' '}
                        <span className="font-mono text-[#7ef0a6]">{justCreated.requestCode}</span>
                      </p>
                      <p className="text-[#b6ebd0] text-xs mt-0.5">
                        Nuestro equipo ya fue notificado sobre <strong>{justCreated.characterName}</strong> y publicaremos tu cotización aquí mismo.
                      </p>
                    </div>
                    {ownerWaUrl ? (
                      <a
                        href={ownerWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md bg-[#0f5c4e] hover:bg-[#147463] border border-[#2ca58d] text-xs font-semibold text-[#e8fff5]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Escribir al dueño ({formattedPhone})</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    ) : (
                      <p className="text-[11px] text-[#9de5c2]">
                        Para reservar directamente, el WhatsApp de {storeSettings.ownerName} estará disponible muy pronto.
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJustCreated(null)}
                  className="text-xs font-semibold text-[#7ef0a6] hover:underline self-start sm:self-center cursor-pointer"
                >
                  Ocultar
                </button>
              </div>
            );
          })()}

          {!user ? (
            <div className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-8 sm:p-12 text-center">
              <PackageSearch className="w-10 h-10 text-[#6cc4ff] mx-auto mb-3" strokeWidth={1.5} />
              <h2 className="font-display text-xl font-bold text-[#e8f4ff] mb-2">
                Inicia sesión para ver tus encargos
              </h2>
              <p className="text-sm text-[#a6c8f0] max-w-md mx-auto mb-6 leading-relaxed">
                Aquí aparecerán tus solicitudes bajo pedido, cotizaciones en USD y el avance de importación hacia Ecuador.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] text-sm font-bold cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Continuar con Google</span>
              </button>
            </div>
          ) : loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#98c0eb]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Cargando tus solicitudes...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-8 sm:p-12 text-center">
              <PackageSearch className="w-10 h-10 text-[#6cc4ff] mx-auto mb-3" strokeWidth={1.5} />
              <h2 className="font-display text-xl font-bold text-[#e8f4ff] mb-2">
                Aún no tienes figuras bajo pedido
              </h2>
              <p className="text-sm text-[#a6c8f0] max-w-md mx-auto mb-6 leading-relaxed">
                Cuéntanos qué personaje o edición estás buscando y te preparamos una cotización personalizada.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('new')}
                className="px-5 py-2.5 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] text-sm font-bold cursor-pointer"
              >
                Crear primera solicitud
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => {
                const statusMeta = CUSTOM_REQUEST_STATUS_META[req.status];
                const isTerminal = req.status === 'arrived' || req.status === 'cancelled';
                const canApprove = req.status === 'quoted';
                const canCancel = req.status === 'reviewing' || req.status === 'quoted';
                const safeLink = req.referenceUrl && isSafeHttpUrl(req.referenceUrl);

                return (
                  <article
                    key={req.id}
                    className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-5 sm:p-6 space-y-5"
                  >
                    {/* Top row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#1f4794]">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(req.requestCode)}
                            className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#6cc4ff] hover:text-[#a8dcff] cursor-pointer"
                            title="Copiar código"
                          >
                            <span>{req.requestCode}</span>
                            {copiedCode === req.requestCode ? (
                              <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <span className="text-[#4b85db]/60">·</span>
                          <span className="text-xs text-[#98c0eb]">
                            {req.createdAtMs ? formatDateTimeEs(req.createdAtMs) : 'Recién enviada'}
                          </span>
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-[#e8f4ff]">
                          {req.characterName}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#a8caf0]">
                          {req.animeSeries}
                          {req.brandLine ? ` · ${req.brandLine}` : ''}
                          {req.scaleOrSize ? ` · ${req.scaleOrSize}` : ''}
                          {' · '}
                          Cantidad: <strong className="text-[#e8f4ff] tabular-nums">{req.quantity}</strong>
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className={`text-sm font-bold ${statusMeta.textClass}`}>
                          {statusMeta.label}
                        </p>
                        <p className="text-xs text-[#98c0eb] mt-0.5 max-w-xs">
                          {statusMeta.description}
                        </p>
                      </div>
                    </div>

                    {/* Progress timeline */}
                    {req.status !== 'cancelled' && (
                      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                        {CUSTOM_REQUEST_TIMELINE_STEPS.map((step, idx) => {
                          const done = statusMeta.stepIndex >= idx;
                          return (
                            <div key={step.key} className="space-y-1.5">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  done ? 'bg-[#4fb7ff]' : 'bg-[#193b80]'
                                }`}
                              />
                              <p
                                className={`text-[10px] sm:text-xs truncate ${
                                  done ? 'text-[#e8f4ff] font-medium' : 'text-[#7ca5d6]'
                                }`}
                              >
                                {step.label}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Official Admin Quote Box */}
                    {(req.quotedPriceUsd > 0 || req.estimatedWeeks || req.adminNotes) && (
                      <div className="bg-[#082054] border border-[#4fb7ff]/60 rounded-lg p-4 space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-[#6cc4ff] uppercase tracking-wider">
                            Cotización Daniels Toys
                          </span>
                          {req.quotedPriceUsd > 0 && (
                            <span className="font-display text-xl font-extrabold text-[#eef6ff] tabular-nums">
                              {formatMxn(req.quotedPriceUsd)}
                            </span>
                          )}
                        </div>
                        {req.estimatedWeeks && (
                          <p className="text-xs text-[#cbe3fc]">
                            <strong className="text-[#e8f4ff]">Tiempo estimado:</strong>{' '}
                            {req.estimatedWeeks}
                          </p>
                        )}
                        {req.adminNotes && (
                          <p className="text-xs text-[#a8caf0] leading-relaxed">
                            {req.adminNotes}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#a8caf0]">
                      <div>
                        <span className="block text-[#7ca5d6]">Edición</span>
                        <span className="text-[#e8f4ff] font-medium">
                          {EDITION_PREFERENCE_META[req.editionPreference].label}
                        </span>
                        {req.wantProtector && (
                          <span className="block text-[#6cc4ff] mt-0.5">
                            + Con protector acrílico
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="block text-[#7ca5d6]">Presupuesto ref.</span>
                        <span className="text-[#e8f4ff] font-medium tabular-nums">
                          {req.maxBudgetUsd > 0 ? formatMxn(req.maxBudgetUsd) : 'Sin tope definido'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[#7ca5d6]">Destino</span>
                        <span className="text-[#e8f4ff] font-medium">
                          {req.city}, {req.province}
                        </span>
                        <span className="block text-[#98c0eb] mt-0.5">{req.phone}</span>
                      </div>
                    </div>

                    {(req.notes || safeLink) && (
                      <div className="space-y-1.5 text-xs text-[#a8caf0] pt-2 border-t border-[#1c428a]/70">
                        {req.notes && <p className="leading-relaxed">{req.notes}</p>}
                        {safeLink && (
                          <a
                            href={req.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[#6cc4ff] hover:text-[#a8dcff] underline underline-offset-2 break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>Ver enlace de referencia</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Owner Actions */}
                    {!isTerminal && (canApprove || canCancel) && (
                      <div className="pt-3 border-t border-[#1f4794] flex flex-wrap items-center justify-end gap-2.5">
                        {canApprove && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleApprove(req.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] disabled:opacity-60 text-[#041438] text-xs font-bold cursor-pointer"
                          >
                            {busyId === req.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Aprobar cotización</span>
                          </button>
                        )}

                        {canCancel &&
                          (confirmCancelId === req.id ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-[#ffb3c6]">¿Cancelar?</span>
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() => void handleCancel(req.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#8c2d4b] hover:bg-[#a63559] text-[#fff] text-xs font-semibold cursor-pointer"
                              >
                                Sí, cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="px-3 py-1.5 rounded-lg border border-[#2a5ab3] text-[#cbe3fc] text-xs cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(req.id)}
                              className="px-3.5 py-2 rounded-lg border border-[#3a5c9e] hover:border-[#ff9fb6] text-xs font-medium text-[#cbe3fc] hover:text-[#ff9fb6] transition-colors cursor-pointer"
                            >
                              Cancelar solicitud
                            </button>
                          ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
