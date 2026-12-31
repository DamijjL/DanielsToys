import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  deleteBankAccountAdmin,
  reviewOrderPaymentAdmin,
  saveBankAccountAdmin,
  savePaymentConfigAdmin,
  uploadProductImageFileAdmin,
} from '../lib/firestoreService';
import {
  countActiveDigitalMethods,
  ECUADOR_BANKS,
  findDuplicatePaymentReferences,
  getPaymentDomainWarning,
  isDigitalPaymentMethod,
  isSafePaymentQrSrc,
  ORDER_PAYMENT_STATUS_META,
  OTHER_BANK_OPTION,
} from '../lib/payments';
import { formatDateTimeEs, formatMxn, PAYMENT_METHODS } from '../lib/shipping';
import {
  BLUEPRINT_LIMITS,
  type BankAccountEntry,
  type Order,
  type OrderPaymentRecord,
  type PaymentConfig,
} from '../types/store';
import { ResilientImage } from './ResilientImage';

interface AdminPaymentsTabProps {
  currentUser: User | null;
  orders: Order[];
  orderPayments: Record<string, OrderPaymentRecord>;
  onOrderPaymentUpdated: (orderId: string, record: OrderPaymentRecord) => void;
  paymentConfig: PaymentConfig;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  bankAccounts: BankAccountEntry[];
  onBankAccountsUpdated: (next: BankAccountEntry[]) => void;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminPaymentsTab({
  currentUser,
  orders,
  orderPayments,
  onOrderPaymentUpdated,
  paymentConfig,
  onPaymentConfigUpdated,
  bankAccounts,
  onBankAccountsUpdated,
  onFlash,
  onError,
}: AdminPaymentsTabProps) {
  const [cashOnDeliveryEnabled, setCashOnDeliveryEnabled] = useState(
    paymentConfig.cashOnDeliveryEnabled,
  );
  const [deunaEnabled, setDeunaEnabled] = useState(paymentConfig.deunaEnabled);
  const [deunaHolder, setDeunaHolder] = useState(paymentConfig.deunaHolder);
  const [deunaPhone, setDeunaPhone] = useState(paymentConfig.deunaPhone);
  const [deunaLink, setDeunaLink] = useState(paymentConfig.deunaLink);
  const [deunaQrUrl, setDeunaQrUrl] = useState(paymentConfig.deunaQrUrl);

  const [bankTransferEnabled, setBankTransferEnabled] = useState(
    paymentConfig.bankTransferEnabled,
  );
  const [bankName, setBankName] = useState(paymentConfig.bankName);
  const [bankAccountType, setBankAccountType] = useState<'ahorros' | 'corriente'>(
    paymentConfig.bankAccountType,
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(paymentConfig.bankAccountNumber);
  const [bankAccountHolder, setBankAccountHolder] = useState(paymentConfig.bankAccountHolder);
  const [bankHolderId, setBankHolderId] = useState(paymentConfig.bankHolderId);
  const [bankEmail, setBankEmail] = useState(paymentConfig.bankEmail);

  const [payphoneEnabled, setPayphoneEnabled] = useState(paymentConfig.payphoneEnabled);
  const [payphoneLink, setPayphoneLink] = useState(paymentConfig.payphoneLink);
  const [payphoneNote, setPayphoneNote] = useState(paymentConfig.payphoneNote);

  const [paypalEnabled, setPaypalEnabled] = useState(paymentConfig.paypalEnabled);
  const [paypalLink, setPaypalLink] = useState(paymentConfig.paypalLink);
  const [paypalNote, setPaypalNote] = useState(paymentConfig.paypalNote);

  const [cardLinkEnabled, setCardLinkEnabled] = useState(paymentConfig.cardLinkEnabled);
  const [cardLinkUrl, setCardLinkUrl] = useState(paymentConfig.cardLinkUrl);
  const [cardLinkLabel, setCardLinkLabel] = useState(paymentConfig.cardLinkLabel);

  const [digitalInstructions, setDigitalInstructions] = useState(
    paymentConfig.digitalInstructions,
  );

  const [uploadingQr, setUploadingQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewNotesDraft, setReviewNotesDraft] = useState<Record<string, string>>({});
  const [reviewingOrderId, setReviewingOrderId] = useState<string | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  // Additional Ecuadorian bank accounts CRUD state
  const [extraBankFormOpen, setExtraBankFormOpen] = useState(false);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [extraBankSelect, setExtraBankSelect] = useState<string>('Banco Guayaquil');
  const [extraBankCustom, setExtraBankCustom] = useState('');
  const [extraAccountType, setExtraAccountType] = useState<'ahorros' | 'corriente'>('ahorros');
  const [extraAccountNumber, setExtraAccountNumber] = useState('');
  const [extraAccountHolder, setExtraAccountHolder] = useState('');
  const [extraHolderId, setExtraHolderId] = useState('');
  const [extraEmail, setExtraEmail] = useState('');
  const [extraTransferNote, setExtraTransferNote] = useState(
    'Aceptamos transferencias directas e interbancarias.',
  );
  const [extraActive, setExtraActive] = useState(true);
  const [savingBank, setSavingBank] = useState(false);
  const [deletingBankId, setDeletingBankId] = useState<string | null>(null);
  const [confirmDeleteBankId, setConfirmDeleteBankId] = useState<string | null>(null);

  const isPrimaryKnownBank =
    bankName === '' ||
    (ECUADOR_BANKS.includes(bankName) && bankName !== OTHER_BANK_OPTION);
  const primarySelectValue =
    bankName === ''
      ? ''
      : isPrimaryKnownBank
        ? bankName
        : OTHER_BANK_OPTION;

  useEffect(() => {
    setCashOnDeliveryEnabled(paymentConfig.cashOnDeliveryEnabled);
    setDeunaEnabled(paymentConfig.deunaEnabled);
    setDeunaHolder(paymentConfig.deunaHolder);
    setDeunaPhone(paymentConfig.deunaPhone);
    setDeunaLink(paymentConfig.deunaLink);
    setDeunaQrUrl(paymentConfig.deunaQrUrl);
    setBankTransferEnabled(paymentConfig.bankTransferEnabled);
    setBankName(paymentConfig.bankName);
    setBankAccountType(paymentConfig.bankAccountType);
    setBankAccountNumber(paymentConfig.bankAccountNumber);
    setBankAccountHolder(paymentConfig.bankAccountHolder);
    setBankHolderId(paymentConfig.bankHolderId);
    setBankEmail(paymentConfig.bankEmail);
    setPayphoneEnabled(paymentConfig.payphoneEnabled);
    setPayphoneLink(paymentConfig.payphoneLink);
    setPayphoneNote(paymentConfig.payphoneNote);
    setPaypalEnabled(paymentConfig.paypalEnabled);
    setPaypalLink(paymentConfig.paypalLink);
    setPaypalNote(paymentConfig.paypalNote);
    setCardLinkEnabled(paymentConfig.cardLinkEnabled);
    setCardLinkUrl(paymentConfig.cardLinkUrl);
    setCardLinkLabel(paymentConfig.cardLinkLabel);
    setDigitalInstructions(paymentConfig.digitalInstructions);
  }, [paymentConfig]);

  const handleUploadQr = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingQr(true);
    onError('');
    try {
      const fbUrl = await uploadProductImageFileAdmin(file, 'DEUNA-QR');
      setDeunaQrUrl(fbUrl);
      onFlash('Código QR subido a Firebase. Recuerda pulsar Guardar pagos.');
    } catch (err) {
      onError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo subir la imagen QR. Prueba con JPG, PNG o WebP.',
      );
    } finally {
      setUploadingQr(false);
    }
  };

  const activeExtraBanksCount = bankAccounts.filter(
    (b) => b.active && b.bankName.trim().length >= 2 && b.accountNumber.replace(/\D/g, '').length >= 6,
  ).length;

  const resetExtraBankForm = () => {
    setEditingBankId(null);
    setExtraBankSelect('Banco Guayaquil');
    setExtraBankCustom('');
    setExtraAccountType('ahorros');
    setExtraAccountNumber('');
    setExtraAccountHolder('');
    setExtraHolderId('');
    setExtraEmail('');
    setExtraTransferNote('Aceptamos transferencias directas e interbancarias.');
    setExtraActive(true);
    setExtraBankFormOpen(false);
  };

  const openNewExtraBank = () => {
    resetExtraBankForm();
    setExtraBankFormOpen(true);
  };

  const openEditExtraBank = (bank: BankAccountEntry) => {
    setEditingBankId(bank.id);
    if (ECUADOR_BANKS.includes(bank.bankName) && bank.bankName !== OTHER_BANK_OPTION) {
      setExtraBankSelect(bank.bankName);
      setExtraBankCustom('');
    } else {
      setExtraBankSelect(OTHER_BANK_OPTION);
      setExtraBankCustom(bank.bankName);
    }
    setExtraAccountType(bank.accountType);
    setExtraAccountNumber(bank.accountNumber);
    setExtraAccountHolder(bank.accountHolder);
    setExtraHolderId(bank.holderId);
    setExtraEmail(bank.email);
    setExtraTransferNote(bank.transferNote);
    setExtraActive(bank.active);
    setExtraBankFormOpen(true);
  };

  const handleSaveExtraBank = async () => {
    setSavingBank(true);
    onError('');
    try {
      const resolvedBankName =
        extraBankSelect === OTHER_BANK_OPTION ? extraBankCustom.trim() : extraBankSelect;
      const saved = await saveBankAccountAdmin(
        {
          id: editingBankId ?? undefined,
          bankName: resolvedBankName,
          accountType: extraAccountType,
          accountNumber: extraAccountNumber,
          accountHolder: extraAccountHolder,
          holderId: extraHolderId,
          email: extraEmail,
          transferNote: extraTransferNote,
          active: extraActive,
        },
        currentUser,
      );
      const nextList = editingBankId
        ? bankAccounts.map((b) => (b.id === saved.id ? saved : b))
        : [...bankAccounts, saved];
      onBankAccountsUpdated(nextList);
      onFlash(
        editingBankId
          ? `Cuenta ${saved.bankName} actualizada.`
          : `Cuenta ${saved.bankName} agregada. Ya disponible en el checkout.`,
      );
      resetExtraBankForm();
    } catch (err) {
      onError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo guardar la cuenta bancaria.',
      );
    } finally {
      setSavingBank(false);
    }
  };

  const handleToggleExtraBank = async (bank: BankAccountEntry) => {
    setSavingBank(true);
    onError('');
    try {
      const saved = await saveBankAccountAdmin(
        {
          id: bank.id,
          bankName: bank.bankName,
          accountType: bank.accountType,
          accountNumber: bank.accountNumber,
          accountHolder: bank.accountHolder,
          holderId: bank.holderId,
          email: bank.email,
          transferNote: bank.transferNote,
          active: !bank.active,
        },
        currentUser,
      );
      onBankAccountsUpdated(bankAccounts.map((b) => (b.id === saved.id ? saved : b)));
      onFlash(
        saved.active
          ? `${saved.bankName} visible para clientes.`
          : `${saved.bankName} oculta temporalmente.`,
      );
    } catch {
      onError('No se pudo cambiar el estado de la cuenta bancaria.');
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteExtraBank = async (bank: BankAccountEntry) => {
    setDeletingBankId(bank.id);
    onError('');
    try {
      await deleteBankAccountAdmin(bank.id, bank.bankName, currentUser);
      onBankAccountsUpdated(bankAccounts.filter((b) => b.id !== bank.id));
      setConfirmDeleteBankId(null);
      onFlash(`Cuenta ${bank.bankName} eliminada.`);
    } catch {
      onError('No se pudo eliminar la cuenta bancaria.');
    } finally {
      setDeletingBankId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      const saved = await savePaymentConfigAdmin(
        {
          cashOnDeliveryEnabled,
          deunaEnabled,
          deunaHolder,
          deunaPhone,
          deunaLink,
          deunaQrUrl,
          bankTransferEnabled,
          bankName,
          bankAccountType,
          bankAccountNumber,
          bankAccountHolder,
          bankHolderId,
          bankEmail,
          payphoneEnabled,
          payphoneLink,
          payphoneNote,
          paypalEnabled,
          paypalLink,
          paypalNote,
          cardLinkEnabled,
          cardLinkUrl,
          cardLinkLabel,
          digitalInstructions,
        },
        currentUser,
        activeExtraBanksCount,
      );
      onPaymentConfigUpdated(saved);
      onFlash('Pagos digitales guardados en la consola. Ya están activos en el carrito.');
    } catch (err) {
      onError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo guardar la configuración de pagos digitales.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReviewPayment = async (orderId: string, status: 'verified' | 'rejected') => {
    if (!currentUser) return;
    setReviewingOrderId(orderId);
    onError('');
    try {
      const updated = await reviewOrderPaymentAdmin(
        currentUser,
        orderId,
        status,
        reviewNotesDraft[orderId] ?? orderPayments[orderId]?.reviewNote ?? '',
      );
      onOrderPaymentUpdated(orderId, updated);
      onFlash(
        status === 'verified'
          ? 'Comprobante de pago verificado correctamente.'
          : 'Comprobante rechazado / marcado para corrección.',
      );
    } catch {
      onError('No se pudo actualizar el estado del comprobante de pago.');
    } finally {
      setReviewingOrderId(null);
    }
  };

  const activeDigitalCount = countActiveDigitalMethods(
    {
      ...paymentConfig,
      deunaEnabled,
      bankTransferEnabled,
      payphoneEnabled,
      paypalEnabled,
      cardLinkEnabled,
    },
    bankAccounts,
  );

  const digitalOrders = orders.filter((o) => isDigitalPaymentMethod(o.paymentMethod));
  const pendingReviewCount = digitalOrders.filter(
    (o) => orderPayments[o.id]?.status === 'submitted',
  ).length;
  const duplicateRefOrderIds = findDuplicatePaymentReferences(orderPayments);
  const deunaDomainWarning = getPaymentDomainWarning('deuna', deunaLink);
  const payphoneDomainWarning = getPaymentDomainWarning('payphone', payphoneLink);
  const paypalDomainWarning = getPaymentDomainWarning('paypal', paypalLink);

  return (
    <div className="space-y-8">
      {/* Comprobantes recibidos (verificación protegida dentro de la Consola) */}
      <section className="space-y-3.5">
        <div className="bg-[#070707] border border-[#262626] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#7ef0a6]" />
              <span>Comprobantes de pagos digitales ({digitalOrders.length})</span>
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-0.5">
              Solo desde la Consola de seguridad desbloqueada puedes verificar o rechazar referencias de pago enviadas por clientes.
            </p>
          </div>
          {pendingReviewCount > 0 && (
            <span className="text-xs font-semibold text-[#ffd873] tabular-nums shrink-0">
              {pendingReviewCount} por revisar
            </span>
          )}
        </div>

        {digitalOrders.length === 0 ? (
          <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl p-8 text-center text-xs text-[#8c8c8c]">
            Todavía no hay pedidos realizados con métodos de pago digitales.
          </div>
        ) : (
          <div className="space-y-3">
            {digitalOrders.map((o) => {
              const pRec = orderPayments[o.id];
              const pMeta = pRec
                ? ORDER_PAYMENT_STATUS_META[pRec.status]
                : ORDER_PAYMENT_STATUS_META.pending_payment;
              return (
                <div
                  key={o.id}
                  className="bg-[#070707] border border-[#222222] rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[#a3a3a3]">
                        <span className="font-mono font-bold text-white">#{o.orderCode}</span>
                        {' · '}
                        {PAYMENT_METHODS[o.paymentMethod].label}
                        {' · '}
                        {formatDateTimeEs(o.createdAtMs)}
                      </p>
                      <p className="text-white font-semibold mt-0.5 truncate">
                        {o.recipientName} ({o.phone}) — {o.itemsSummary}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-display text-sm font-bold text-[#5cd1ff] tabular-nums">
                        {formatMxn(o.totalMxn)}
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${pMeta.badgeClass}`}
                      >
                        {pMeta.label}
                      </span>
                    </div>
                  </div>

                  {pRec ? (
                    <div className="space-y-2.5 pt-2.5 border-t border-[#1f1f1f]">
                      {duplicateRefOrderIds.has(o.id) && (
                        <div className="rounded-lg border border-[#a63a3a] bg-[#240a10] px-3 py-2 flex items-start gap-2 text-[11px] text-[#ff9eb0]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#ff5cae]" />
                          <span>
                            <strong>Alerta de comprobante duplicado:</strong> esta misma referencia{' '}
                            <span className="font-mono">{pRec.referenceCode}</span> aparece en más
                            de un pedido. Revisa tu banco o app antes de aprobar.
                          </span>
                        </div>
                      )}
                      {o.status === 'cancelled' && (
                        <p className="text-[11px] text-[#ffd873]">
                          Este pedido está cancelado; no se recomienda aprobar el cobro sin
                          coordinar primero con el cliente.
                        </p>
                      )}
                      <div className="text-[#d4d4d4] flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Referencia:{' '}
                          <strong className="font-mono text-[#7ef0a6]">{pRec.referenceCode}</strong>
                        </span>
                        {pRec.payerName && <span>Titular: {pRec.payerName}</span>}
                        {pRec.receiptNote && <span>Nota cliente: {pRec.receiptNote}</span>}
                        {pRec.reviewedBy && (
                          <span className="text-[#8c8c8c]">Revisado por: {pRec.reviewedBy}</span>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.paymentReviewNoteMax}
                          value={reviewNotesDraft[o.id] ?? pRec.reviewNote ?? ''}
                          onChange={(e) =>
                            setReviewNotesDraft((prev) => ({
                              ...prev,
                              [o.id]: e.target.value,
                            }))
                          }
                          placeholder="Nota de revisión (ej. Verificado en app Deuna!)"
                          className="flex-1 h-9 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                        />
                        <button
                          type="button"
                          disabled={reviewingOrderId === o.id || o.status === 'cancelled'}
                          onClick={() => void handleReviewPayment(o.id, 'verified')}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#09291f] hover:bg-[#0f3d2f] border border-[#1f8a73] text-[#7ef0a6] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {reviewingOrderId === o.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Verificar pago</span>
                        </button>
                        <button
                          type="button"
                          disabled={reviewingOrderId === o.id}
                          onClick={() => void handleReviewPayment(o.id, 'rejected')}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#240a10] hover:bg-[#381018] border border-[#732333] text-[#ff9eb0] font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[#8c8c8c] pt-2 border-t border-[#1f1f1f]">
                      El cliente todavía no ha enviado el número de comprobante.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Configuración de métodos de cobro */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="bg-[#070707] border border-[#262626] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#ff5cae]" />
              <span>Configuración de pagos digitales (Ecuador · USD)</span>
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-1 max-w-2xl">
              Activa y configura <strong className="text-white">Deuna! (con QR), transferencia bancaria, PayPhone, PayPal</strong> o enlace de tarjeta. Todo queda protegido dentro de la Consola de seguridad.
            </p>
          </div>
          <div className="text-xs font-semibold text-[#5cd1ff] tabular-nums whitespace-nowrap shrink-0">
            {activeDigitalCount}{' '}
            {activeDigitalCount === 1 ? 'método digital activo' : 'métodos digitales activos'}
          </div>
        </div>

        <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#a3a3a3]">
          <ShieldCheck className="w-4 h-4 text-[#7ef0a6] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-white">Seguridad:</strong> coloca únicamente datos públicos de cobro (enlaces{' '}
            <span className="font-mono text-[#5cd1ff]">https://</span>, número de cuenta, celular y QR). Nunca pegues contraseñas bancarias ni llaves privadas de API.
          </p>
        </div>

        <div className="rounded-xl border border-[#38bdf8]/40 bg-[#071526] px-4 py-3 text-xs text-[#bae6fd] leading-relaxed">
          <strong className="text-white">Modo actual: solo transferencia bancaria activa en la tienda.</strong>{' '}
          Deuna!, PayPhone, PayPal, link de tarjeta y contra entrega siguen guardados abajo en{' '}
          <strong>fase de desarrollo</strong> y están ocultos para los compradores.
        </div>

        <div className="grid grid-cols-1 gap-5 items-start">
          {/* Bank Transfer Ecuador (Active Live Method) */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#5cd1ff]" />
                <h3 className="font-display text-base font-bold text-white">
                  Transferencia bancaria (principal)
                </h3>
              </div>
              <ToggleSwitch
                checked={bankTransferEnabled}
                onChange={setBankTransferEnabled}
                label="Activar transferencia bancaria"
              />
            </div>

            <p className="text-[11px] text-[#a3a3a3] leading-relaxed">
              Acepta <strong className="text-white">Banco Guayaquil, Pichincha, Produbanco, Pacífico, cooperativas</strong> y transferencias interbancarias. Configura aquí tu cuenta principal y agrega más bancos en la sección de abajo.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">Banco</label>
                <select
                  value={primarySelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === OTHER_BANK_OPTION) {
                      setBankName(isPrimaryKnownBank ? '' : bankName || 'Otro banco');
                    } else {
                      setBankName(val);
                    }
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white focus:outline-none focus:border-[#ff45a2]"
                >
                  <option value="">Selecciona un banco...</option>
                  {ECUADOR_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                {primarySelectValue === OTHER_BANK_OPTION && (
                  <input
                    type="text"
                    maxLength={80}
                    value={bankName === OTHER_BANK_OPTION ? '' : bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Escribe el banco o cooperativa"
                    className="w-full h-9 mt-2 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Tipo de cuenta
                </label>
                <select
                  value={bankAccountType}
                  onChange={(e) =>
                    setBankAccountType(e.target.value === 'corriente' ? 'corriente' : 'ahorros')
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white focus:outline-none focus:border-[#ff45a2]"
                >
                  <option value="ahorros">Ahorros</option>
                  <option value="corriente">Corriente</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Número de cuenta
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.bankAccountNumberMax}
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Ej. 0012345678"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Cédula / RUC
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.bankHolderIdMax}
                  value={bankHolderId}
                  onChange={(e) => setBankHolderId(e.target.value)}
                  placeholder="Ej. 1712345678001"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">Titular</label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.paymentTextMax}
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  placeholder="Nombre completo del titular"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Correo para comprobante
                </label>
                <input
                  type="email"
                  maxLength={200}
                  value={bankEmail}
                  onChange={(e) => setBankEmail(e.target.value)}
                  placeholder="pagos@danielstoys.com"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#1f1f1f]">
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Instrucción general para transferencias
              </label>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.paymentInstructionsMax}
                value={digitalInstructions}
                onChange={(e) => setDigitalInstructions(e.target.value)}
                className="w-full p-3 rounded-lg border border-[#2a2a2a] bg-black text-xs sm:text-sm text-white leading-relaxed focus:outline-none focus:border-[#ff45a2]"
              />
            </div>
          </section>

          <details className="rounded-xl border border-[#242424] bg-[#050505] p-4">
            <summary className="cursor-pointer text-xs sm:text-sm font-semibold text-[#a3a3a3] hover:text-white select-none">
              Otros métodos en fase de desarrollo (ocultos en la tienda)
            </summary>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start mt-4">
          {/* Deuna! */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#ff5cae]" />
                <h3 className="font-display text-base font-bold text-white">
                  Deuna! (Banco Pichincha / QR)
                </h3>
              </div>
              <ToggleSwitch checked={deunaEnabled} onChange={setDeunaEnabled} label="Activar Deuna!" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Titular Deuna!
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.paymentTextMax}
                  value={deunaHolder}
                  onChange={(e) => setDeunaHolder(e.target.value)}
                  placeholder="Ej. Daniel Ramírez"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Celular o ID Deuna!
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.phoneMax}
                  value={deunaPhone}
                  onChange={(e) => setDeunaPhone(e.target.value)}
                  placeholder="Ej. 0991234567"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-sm font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Enlace directo Deuna! (opcional, https://)
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.paymentUrlMax}
                value={deunaLink}
                onChange={(e) => setDeunaLink(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
              />
              {deunaDomainWarning && (
                <p className="text-[11px] text-[#ffd873] mt-1">{deunaDomainWarning}</p>
              )}
            </div>

            <div className="rounded-lg border border-[#262626] bg-black p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="w-24 h-24 rounded-lg bg-white border border-[#333333] flex items-center justify-center overflow-hidden shrink-0">
                {isSafePaymentQrSrc(deunaQrUrl) ? (
                  <ResilientImage
                    src={deunaQrUrl}
                    alt="Vista previa QR Deuna!"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <QrCode className="w-8 h-8 text-black/50" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2 w-full">
                <p className="text-xs font-semibold text-white">Imagen QR de cobro</p>
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadQr(e)}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={uploadingQr}
                    onClick={() => qrInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#333333] bg-[#141414] hover:bg-[#222222] text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                  >
                    {uploadingQr ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[#5cd1ff]" />
                    )}
                    <span>{uploadingQr ? 'Subiendo...' : 'Subir QR'}</span>
                  </button>
                  {deunaQrUrl && (
                    <button
                      type="button"
                      onClick={() => setDeunaQrUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[#5c1a2a] bg-[#1c090e] text-xs text-[#ff9eb0] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={500}
                  value={deunaQrUrl}
                  onChange={(e) => setDeunaQrUrl(e.target.value)}
                  placeholder="O pega URL https:// de tu imagen QR"
                  className="w-full h-9 px-2.5 rounded-lg border border-[#2a2a2a] bg-[#0a0a0a] text-[11px] font-mono text-white placeholder:font-sans placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            </div>
          </section>

          {/* PayPhone */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#ff8a4c]" />
                <h3 className="font-display text-base font-bold text-white">
                  PayPhone (Ecuador)
                </h3>
              </div>
              <ToggleSwitch
                checked={payphoneEnabled}
                onChange={setPayphoneEnabled}
                label="Activar PayPhone"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Enlace de cobro PayPhone (https://)
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.paymentUrlMax}
                value={payphoneLink}
                onChange={(e) => setPayphoneLink(e.target.value)}
                placeholder="https://ppls.me/tu-enlace"
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
              />
              {payphoneDomainWarning && (
                <p className="text-[11px] text-[#ffd873] mt-1">{payphoneDomainWarning}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Nota breve para el cliente
              </label>
              <input
                type="text"
                maxLength={160}
                value={payphoneNote}
                onChange={(e) => setPayphoneNote(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs text-white focus:outline-none focus:border-[#ff45a2]"
              />
            </div>
          </section>

          {/* PayPal */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#5cd1ff]" />
                <h3 className="font-display text-base font-bold text-white">PayPal (USD)</h3>
              </div>
              <ToggleSwitch
                checked={paypalEnabled}
                onChange={setPaypalEnabled}
                label="Activar PayPal"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Enlace PayPal.me o botón (https://)
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.paymentUrlMax}
                value={paypalLink}
                onChange={(e) => setPaypalLink(e.target.value)}
                placeholder="https://paypal.me/danielstoys"
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
              />
              {paypalDomainWarning && (
                <p className="text-[11px] text-[#ffd873] mt-1">{paypalDomainWarning}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Nota breve para el cliente
              </label>
              <input
                type="text"
                maxLength={160}
                value={paypalNote}
                onChange={(e) => setPaypalNote(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs text-white focus:outline-none focus:border-[#ff45a2]"
              />
            </div>
          </section>

          {/* Generic Card Link */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#ff5cae]" />
                <h3 className="font-display text-base font-bold text-white">
                  Link de tarjeta (otro)
                </h3>
              </div>
              <ToggleSwitch
                checked={cardLinkEnabled}
                onChange={setCardLinkEnabled}
                label="Activar link de tarjeta"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Enlace seguro (https://)
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.paymentUrlMax}
                  value={cardLinkUrl}
                  onChange={(e) => setCardLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Texto del botón
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={cardLinkLabel}
                  onChange={(e) => setCardLinkLabel(e.target.value)}
                  placeholder="Pagar con tarjeta"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-black text-xs text-white focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            </div>
          </section>

          {/* Cash on delivery */}
          <section className="bg-[#070707] border border-[#222222] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#7ef0a6]" />
                <h3 className="font-display text-base font-bold text-white">
                  Pago contra entrega (efectivo)
                </h3>
              </div>
              <ToggleSwitch
                checked={cashOnDeliveryEnabled}
                onChange={setCashOnDeliveryEnabled}
                label="Activar pago contra entrega"
              />
            </div>
            <p className="text-[11px] text-[#737373]">
              Oculto en la tienda mientras solo esté activa la transferencia bancaria.
            </p>
          </section>
            </div>
          </details>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Guardando...' : 'Guardar pagos digitales'}</span>
          </button>
        </div>
      </form>

      {/* Cuentas bancarias adicionales (Banco Guayaquil, Produbanco, Pacífico, cooperativas...) */}
      <section className="bg-[#070707] border border-[#262626] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#5cd1ff]" />
              <span>Cuentas bancarias adicionales ({bankAccounts.length})</span>
            </h3>
            <p className="text-xs text-[#a3a3a3] mt-0.5">
              Agrega <strong className="text-white">Banco Guayaquil, Pichincha, Produbanco, Pacífico, Bolivariano, Cooperativa JEP, BanEcuador</strong> u otras entidades. Los clientes verán pestañas para elegir a qué banco transferir (directa o interbancaria).
            </p>
          </div>
          {!extraBankFormOpen && (
            <button
              type="button"
              onClick={openNewExtraBank}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg border border-[#38bdf8]/60 bg-[#071e2b] hover:bg-[#0d3247] text-xs font-bold text-[#7dd8ff] cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar banco</span>
            </button>
          )}
        </div>

        {!bankTransferEnabled && bankAccounts.length > 0 && (
          <p className="text-[11px] text-[#ffd873]">
            Recuerda activar el interruptor de <strong>Transferencia bancaria</strong> arriba y pulsar <strong>Guardar pagos digitales</strong> para que estas cuentas se muestren en el carrito.
          </p>
        )}

        {extraBankFormOpen && (
          <div className="rounded-xl border border-[#333333] bg-black p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">
                {editingBankId ? 'Editar cuenta bancaria' : 'Nueva cuenta bancaria o cooperativa'}
              </p>
              <button
                type="button"
                onClick={resetExtraBankForm}
                aria-label="Cerrar formulario de banco"
                className="p-1 rounded-lg text-[#8c8c8c] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Banco / Cooperativa *
                </label>
                <select
                  value={extraBankSelect}
                  onChange={(e) => setExtraBankSelect(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm text-white focus:outline-none focus:border-[#ff45a2]"
                >
                  {ECUADOR_BANKS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                {extraBankSelect === OTHER_BANK_OPTION && (
                  <input
                    type="text"
                    maxLength={80}
                    value={extraBankCustom}
                    onChange={(e) => setExtraBankCustom(e.target.value)}
                    placeholder="Nombre del banco o cooperativa"
                    className="w-full h-9 mt-2 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Tipo de cuenta *
                </label>
                <select
                  value={extraAccountType}
                  onChange={(e) =>
                    setExtraAccountType(e.target.value === 'corriente' ? 'corriente' : 'ahorros')
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm text-white focus:outline-none focus:border-[#ff45a2]"
                >
                  <option value="ahorros">Ahorros</option>
                  <option value="corriente">Corriente</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Número de cuenta *
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.bankAccountNumberMax}
                  value={extraAccountNumber}
                  onChange={(e) => setExtraAccountNumber(e.target.value)}
                  placeholder="Ej. 0012345678"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Titular completo *
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.paymentTextMax}
                  value={extraAccountHolder}
                  onChange={(e) => setExtraAccountHolder(e.target.value)}
                  placeholder="Nombre del titular"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Cédula / RUC *
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.bankHolderIdMax}
                  value={extraHolderId}
                  onChange={(e) => setExtraHolderId(e.target.value)}
                  placeholder="10 o 13 dígitos"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm font-mono text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                  Correo para comprobante
                </label>
                <input
                  type="email"
                  maxLength={200}
                  value={extraEmail}
                  onChange={(e) => setExtraEmail(e.target.value)}
                  placeholder="pagos@ejemplo.com"
                  className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#d4d4d4] mb-1">
                Nota de transferencia (opcional)
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.bankTransferNoteMax}
                value={extraTransferNote}
                onChange={(e) => setExtraTransferNote(e.target.value)}
                placeholder="Ej. Directa Banco Guayaquil o interbancaria desde cualquier banco."
                className="w-full h-10 px-3 rounded-lg border border-[#2a2a2a] bg-[#070707] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <ToggleSwitch
                checked={extraActive}
                onChange={setExtraActive}
                label="Mostrar cuenta en el carrito"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetExtraBankForm}
                  className="px-3.5 h-9 rounded-lg border border-[#333333] bg-[#111111] hover:bg-[#1c1c1c] text-xs font-semibold text-[#d4d4d4] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void handleSaveExtraBank()}
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingBank ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{editingBankId ? 'Guardar cambios' : 'Agregar cuenta'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {bankAccounts.length === 0 ? (
          <div className="rounded-xl border border-[#1f1f1f] bg-[#050505] p-6 text-center text-xs text-[#8c8c8c]">
            Aún no agregas cuentas bancarias adicionales. Usa <strong className="text-white">Agregar banco</strong> para añadir Banco Guayaquil, Produbanco, Banco del Pacífico, cooperativas y más.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bankAccounts.map((bank) => (
              <div
                key={bank.id}
                className="rounded-xl border border-[#222222] bg-black p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">
                      {bank.bankName}{' '}
                      <span className="font-normal text-[#8c8c8c]">
                        · {bank.accountType === 'corriente' ? 'Corriente' : 'Ahorros'}
                      </span>
                    </p>
                    <p className="font-mono text-[#5cd1ff] mt-0.5">{bank.accountNumber}</p>
                  </div>
                  <button
                    type="button"
                    disabled={savingBank}
                    onClick={() => void handleToggleExtraBank(bank)}
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer shrink-0 ${
                      bank.active
                        ? 'bg-[#09291f] border-[#1f8a73] text-[#7ef0a6]'
                        : 'bg-[#1a1a1a] border-[#333333] text-[#8c8c8c]'
                    }`}
                  >
                    {bank.active ? 'Activa' : 'Oculta'}
                  </button>
                </div>

                <div className="text-[#a3a3a3] space-y-0.5">
                  <p>
                    Titular: <span className="text-[#e5e5e5]">{bank.accountHolder}</span>
                  </p>
                  <p>
                    Cédula/RUC: <span className="font-mono text-[#e5e5e5]">{bank.holderId}</span>
                  </p>
                  {bank.email && <p>Correo: {bank.email}</p>}
                  {bank.transferNote && (
                    <p className="text-[11px] text-[#8c8c8c]">{bank.transferNote}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1f1f1f]">
                  <button
                    type="button"
                    onClick={() => openEditExtraBank(bank)}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#333333] bg-[#111111] hover:bg-[#1f1f1f] text-[#e5e5e5] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Editar</span>
                  </button>
                  {confirmDeleteBankId === bank.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingBankId === bank.id}
                        onClick={() => void handleDeleteExtraBank(bank)}
                        className="px-2.5 h-8 rounded-lg bg-[#732333] text-white font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {deletingBankId === bank.id ? 'Borrando...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBankId(null)}
                        className="px-2 h-8 text-[#a3a3a3] hover:text-white cursor-pointer"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBankId(bank.id)}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[#5c1a2a] bg-[#1c090e] hover:bg-[#330d18] text-[#ff9eb0] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-xs text-[#d4d4d4] cursor-pointer shrink-0 select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        className="sr-only peer"
      />
      <span
        className={`relative w-10 h-5 rounded-full transition-colors border ${
          checked
            ? 'bg-[#d90b74] border-[#ff5cae]'
            : 'bg-[#111111] border-[#333333]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
      <span className="font-semibold hidden sm:inline">{checked ? 'Activo' : 'Oculto'}</span>
    </label>
  );
}
