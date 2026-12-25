import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Package,
  PackageSearch,
  Phone,
  Save,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  deleteAdminNotification,
  markAllAdminNotificationsRead,
  saveStoreSettingsAdmin,
  setAdminNotificationRead,
} from '../lib/firestoreService';
import { formatDateTimeEs, formatMxn } from '../lib/shipping';
import {
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
  normalizeEcuadorWhatsAppDigits,
} from '../lib/whatsapp';
import {
  BLUEPRINT_LIMITS,
  type AdminNotification,
  type AdminNotificationType,
  type StoreSettings,
} from '../types/store';

interface AdminAlertsTabProps {
  notifications: AdminNotification[];
  currentEmail: string;
  storeSettings: StoreSettings;
  onStoreSettingsUpdated: (next: StoreSettings) => void;
  onGoToSection: (section: 'orders' | 'requests' | 'customers') => void;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

const NOTIF_META: Record<
  AdminNotificationType,
  { label: string; colorClass: string; icon: typeof Package }
> = {
  order: { label: 'Nuevo pedido', colorClass: 'text-[#7ef0a6]', icon: Package },
  reservation: { label: 'Reserva con dueño', colorClass: 'text-[#5cd1ff]', icon: MessageCircle },
  custom_request: { label: 'Bajo pedido', colorClass: 'text-[#ffd873]', icon: PackageSearch },
  request_approved: { label: 'Cotización aprobada', colorClass: 'text-[#7ef0a6]', icon: Check },
  order_cancelled: { label: 'Pedido cancelado', colorClass: 'text-[#ff8f8f]', icon: XCircle },
  request_cancelled: { label: 'Encargo cancelado', colorClass: 'text-[#ff8f8f]', icon: XCircle },
  account_created: { label: 'Nueva cuenta', colorClass: 'text-[#ff5cae]', icon: UserPlus },
};

export function AdminAlertsTab({
  notifications,
  currentEmail,
  storeSettings,
  onStoreSettingsUpdated,
  onGoToSection,
  onFlash,
  onError,
}: AdminAlertsTabProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  // Browser notification permission status
  const browserNotifSupported =
    typeof window !== 'undefined' && 'Notification' in window;
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(() =>
    browserNotifSupported ? window.Notification.permission : 'denied',
  );

  // Owner contact & demo settings form
  const [ownerName, setOwnerName] = useState(storeSettings.ownerName);
  const [whatsappInput, setWhatsappInput] = useState(storeSettings.whatsappPhone);
  const [contactEmail, setContactEmail] = useState(storeSettings.contactEmail);
  const [reservationNote, setReservationNote] = useState(storeSettings.reservationNote);
  const [demoMode, setDemoMode] = useState(storeSettings.demoMode);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setOwnerName(storeSettings.ownerName);
    setWhatsappInput(storeSettings.whatsappPhone);
    setContactEmail(storeSettings.contactEmail);
    setReservationNote(storeSettings.reservationNote);
    setDemoMode(storeSettings.demoMode);
  }, [storeSettings]);

  const unreadList = notifications.filter((n) => !n.read);
  const visibleList = filter === 'unread' ? unreadList : notifications;

  const handleRequestBrowserNotif = async () => {
    if (!browserNotifSupported) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotifPerm(result);
      if (result === 'granted') {
        onFlash('Alertas del navegador activadas para este dispositivo.');
      }
    } catch {
      onError('No se pudo solicitar permiso de notificaciones en este navegador.');
    }
  };

  const handleToggleRead = async (n: AdminNotification) => {
    setBusyId(n.id);
    onError('');
    try {
      await setAdminNotificationRead(n.id, !n.read, currentEmail);
    } catch {
      onError('No se pudo actualizar el estado de la notificación.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadList.length === 0) return;
    setMarkingAll(true);
    onError('');
    try {
      await markAllAdminNotificationsRead(
        unreadList.map((n) => n.id),
        currentEmail,
      );
      onFlash('Todas las alertas fueron marcadas como leídas.');
    } catch {
      onError('No se pudieron marcar las alertas como leídas.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    onError('');
    try {
      await deleteAdminNotification(id);
      onFlash('Notificación eliminada.');
    } catch {
      onError('No se pudo eliminar la notificación.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    onError('');
    try {
      const saved = await saveStoreSettingsAdmin({
        ownerName,
        whatsappPhone: whatsappInput,
        contactEmail,
        reservationNote,
        demoMode,
        secondaryPhone: storeSettings.secondaryPhone,
        instagramUrl: storeSettings.instagramUrl,
        tiktokUrl: storeSettings.tiktokUrl,
        facebookUrl: storeSettings.facebookUrl,
        youtubeUrl: storeSettings.youtubeUrl,
        xUrl: storeSettings.xUrl,
        telegramUrl: storeSettings.telegramUrl,
        locationText: storeSettings.locationText,
        scheduleText: storeSettings.scheduleText,
      });
      onStoreSettingsUpdated(saved);
      onFlash('Contacto del dueño y ajustes de tienda guardados en Firebase.');
    } catch (err) {
      onError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo guardar la configuración de contacto.',
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const previewFormattedPhone = formatWhatsAppDisplay(whatsappInput);

  return (
    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Real-time Developer Notifications Inbox */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#eef7ff] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#5cd1ff]" />
              <span>Alertas para desarrolladores</span>
            </h2>
            <p className="text-xs text-[#a1d0f8] mt-0.5">
              Todas las reservas, pedidos y solicitudes llegan en tiempo real a todos los desarrolladores autorizados.
            </p>
          </div>
          {browserNotifSupported && notifPerm !== 'granted' && (
            <button
              type="button"
              onClick={() => void handleRequestBrowserNotif()}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#2e84f0] bg-[#123c8a] hover:bg-[#1558d6] text-xs font-semibold text-[#eef7ff] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {notifPerm === 'denied' ? (
                <BellOff className="w-3.5 h-3.5 text-[#ff8f8f]" />
              ) : (
                <Bell className="w-3.5 h-3.5 text-[#5cd1ff]" />
              )}
              <span>
                {notifPerm === 'denied' ? 'Permiso bloqueado' : 'Activar alertas push'}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-lg bg-[#08204f] border border-[#2157b3] gap-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                filter === 'all' ? 'bg-[#1558d6] text-[#eef7ff]' : 'text-[#b0d9ff]'
              }`}
            >
              Todas ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                filter === 'unread' ? 'bg-[#1558d6] text-[#eef7ff]' : 'text-[#b0d9ff]'
              }`}
            >
              Sin leer ({unreadList.length})
            </button>
          </div>

          {unreadList.length > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-xs font-semibold text-[#d4efff] cursor-pointer disabled:opacity-60"
            >
              {markingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5 text-[#5cd1ff]" />
              )}
              <span>Marcar todas leídas</span>
            </button>
          )}
        </div>

        {visibleList.length === 0 ? (
          <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center text-sm text-[#b0d9ff]">
            {filter === 'unread'
              ? 'No tienes notificaciones pendientes por revisar.'
              : 'Todavía no hay alertas. Cuando un cliente pida o reserve una figura aparecerá aquí al instante.'}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleList.map((n) => {
              const meta = NOTIF_META[n.type] ?? NOTIF_META.order;
              const Icon = meta.icon;
              const customerWaUrl = n.customerPhone
                ? buildWhatsAppUrl(
                    n.customerPhone,
                    `Hola ${n.customerName}, te escribimos de ${storeSettings.ownerName} sobre ${n.productName || n.referenceCode} (${n.referenceCode}).`,
                  )
                : null;
              const isBusy = busyId === n.id;

              return (
                <article
                  key={n.id}
                  className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                    n.read
                      ? 'bg-[#08204f] border-[#1b4ba1]'
                      : 'bg-[#0c2d6e] border-[#38bdf8]/70 shadow-md'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs mb-1">
                        <span className={`inline-flex items-center gap-1 font-semibold ${meta.colorClass}`}>
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="font-mono text-[#96c9f7]">{n.referenceCode}</span>
                        {!n.read && (
                          <span className="text-[#38bdf8] font-semibold">· Nueva</span>
                        )}
                      </div>
                      <h3 className="font-semibold text-sm text-[#eef7ff] leading-snug">
                        {n.title}
                      </h3>
                    </div>
                    {n.amountUsd > 0 && (
                      <span className="text-sm font-bold text-[#5cd1ff] tabular-nums shrink-0">
                        {formatMxn(n.amountUsd)}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#d4efff] leading-relaxed">{n.message}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#96c9f7] pt-1 border-t border-[#1a489c]">
                    <span>
                      Cliente: <strong className="text-[#eef7ff]">{n.customerName}</strong>
                    </span>
                    {n.customerEmail && (
                      <a
                        href={`mailto:${n.customerEmail}`}
                        className="inline-flex items-center gap-1 hover:text-[#5cd1ff]"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{n.customerEmail}</span>
                      </a>
                    )}
                    {n.customerPhone && (
                      <span className="inline-flex items-center gap-1 tabular-nums text-[#d4efff]">
                        <Phone className="w-3 h-3 text-[#5cd1ff]" />
                        <span>{n.customerPhone}</span>
                      </span>
                    )}
                    <span className="ml-auto tabular-nums">
                      {n.createdAtMs ? formatDateTimeEs(n.createdAtMs) : 'Ahora mismo'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {customerWaUrl && (
                      <a
                        href={customerWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-[#0b4a3f] hover:bg-[#106354] border border-[#1f8a73] text-[#9bf5d1] text-xs font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Responder por WhatsApp</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    )}

                    {(n.type === 'order' || n.type === 'order_cancelled') && (
                      <button
                        type="button"
                        onClick={() => onGoToSection('orders')}
                        className="px-2.5 h-8 rounded-md border border-[#2864c4] bg-[#061c45] hover:bg-[#123c8a] text-xs text-[#d4efff] cursor-pointer"
                      >
                        Ver en Pedidos
                      </button>
                    )}

                    {(n.type === 'custom_request' ||
                      n.type === 'request_approved' ||
                      n.type === 'request_cancelled') && (
                      <button
                        type="button"
                        onClick={() => onGoToSection('requests')}
                        className="px-2.5 h-8 rounded-md border border-[#2864c4] bg-[#061c45] hover:bg-[#123c8a] text-xs text-[#d4efff] cursor-pointer"
                      >
                        Ver en Bajo pedido
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleRead(n)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-md border border-[#2864c4] bg-[#061c45] hover:bg-[#123c8a] text-xs text-[#b0d9ff] hover:text-[#eef7ff] cursor-pointer disabled:opacity-50 ml-auto"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{n.read ? 'Marcar no leída' : 'Marcar leída'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(n.id)}
                      aria-label="Eliminar notificación"
                      className="p-1.5 text-[#96c9f7] hover:text-[#ff8f8f] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {n.read && n.readBy && (
                    <p className="text-[10px] text-[#72a6db]">
                      Revisada por {n.readBy}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Owner WhatsApp Contact & Demo Phase Config */}
      <aside className="lg:col-span-5">
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 space-y-4"
        >
          <div className="border-b border-[#1e4fa8] pb-3">
            <h2 className="font-display text-lg font-bold text-[#eef7ff] flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#5cd1ff]" />
              <span>Contacto del dueño y reservas</span>
            </h2>
            <p className="text-xs text-[#a1d0f8] mt-0.5">
              Los clientes usarán este número cuando toquen <strong className="text-[#eef7ff]">Reservar con el dueño</strong> o confirmen un pedido.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#d4efff] mb-1">
              Nombre de contacto / tienda *
            </label>
            <input
              type="text"
              required
              minLength={BLUEPRINT_LIMITS.ownerNameMin}
              maxLength={BLUEPRINT_LIMITS.ownerNameMax}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Ej. Daniel — Daniels Toys"
              className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#d4efff] mb-1">
              Celular / WhatsApp del dueño (Ecuador)
            </label>
            <input
              type="tel"
              maxLength={25}
              value={whatsappInput}
              onChange={(e) => setWhatsappInput(e.target.value)}
              placeholder="Ej. 0991234567 o 593991234567"
              className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
            />
            <p className="mt-1 text-[11px] text-[#96c9f7]">
              {normalizeEcuadorWhatsAppDigits(whatsappInput).length >= 8 ? (
                <>
                  Se enlazará a WhatsApp como{' '}
                  <strong className="text-[#7ef0a6]">{previewFormattedPhone}</strong>.
                </>
              ) : (
                'Pendiente de configurar. Mientras esté vacío, los clientes registran su reserva aquí y les avisa a los desarrolladores.'
              )}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#d4efff] mb-1">
              Correo de respaldo
            </label>
            <input
              type="email"
              maxLength={200}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#d4efff] mb-1">
              Mensaje al reservar una figura
            </label>
            <textarea
              rows={3}
              maxLength={BLUEPRINT_LIMITS.reservationNoteMax}
              value={reservationNote}
              onChange={(e) => setReservationNote(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs sm:text-sm text-[#eef7ff] leading-relaxed"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#d4efff] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="accent-[#38bdf8] mt-0.5"
            />
            <span>
              <strong className="text-[#eef7ff] block">Mostrar aviso de Fase Demo</strong>
              <span className="text-[#96c9f7]">
                Indica discretamente en la tienda que está en fase demo y que las reservas se coordinan con el dueño.
              </span>
            </span>
          </label>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {savingSettings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savingSettings ? 'Guardando...' : 'Guardar contacto'}</span>
          </button>
        </form>
      </aside>
    </div>
  );
}
