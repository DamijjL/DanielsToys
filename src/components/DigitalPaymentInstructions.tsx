import { useState, type FormEvent } from 'react';
import {
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  QrCode,
  Send,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  buildAllBankAccounts,
  hasConfiguredDeunaDetails,
  isDigitalPaymentMethod,
  isSafePaymentHref,
  isSafePaymentQrSrc,
  ORDER_PAYMENT_STATUS_META,
} from '../lib/payments';
import { formatMxn, PAYMENT_METHODS } from '../lib/shipping';
import {
  BLUEPRINT_LIMITS,
  type BankAccountEntry,
  type Order,
  type OrderPaymentRecord,
  type PaymentConfig,
  type PaymentMethod,
} from '../types/store';
import { ResilientImage } from './ResilientImage';

interface DigitalPaymentInstructionsProps {
  order: Order;
  paymentConfig: PaymentConfig;
  bankAccounts?: BankAccountEntry[];
  paymentRecord?: OrderPaymentRecord | null;
  onSubmitProof: (payload: {
    order: Order;
    method: PaymentMethod;
    referenceCode: string;
    payerName: string;
    receiptNote: string;
  }) => Promise<OrderPaymentRecord>;
  compact?: boolean;
}

export function DigitalPaymentInstructions({
  order,
  paymentConfig,
  bankAccounts = [],
  paymentRecord,
  onSubmitProof,
  compact = false,
}: DigitalPaymentInstructionsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [referenceCode, setReferenceCode] = useState(paymentRecord?.referenceCode ?? '');
  const [payerName, setPayerName] = useState(
    paymentRecord?.payerName || order.recipientName || '',
  );
  const [receiptNote, setReceiptNote] = useState(paymentRecord?.receiptNote ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentOk, setSentOk] = useState(false);

  const allBanks = buildAllBankAccounts(paymentConfig, bankAccounts);
  const activeBank =
    allBanks.find((b) => b.id === selectedBankId) ?? allBanks[0] ?? null;

  const method = order.paymentMethod;
  if (!isDigitalPaymentMethod(method)) return null;

  const statusMeta = paymentRecord
    ? ORDER_PAYMENT_STATUS_META[paymentRecord.status]
    : ORDER_PAYMENT_STATUS_META.pending_payment;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // ignore restricted iframe clipboard errors
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSentOk(false);
    setSubmitting(true);
    try {
      await onSubmitProof({
        order,
        method,
        referenceCode,
        payerName,
        receiptNote,
      });
      setSentOk(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo registrar tu comprobante. Revisa el código e intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const hasQr = isSafePaymentQrSrc(paymentConfig.deunaQrUrl);
  const deunaHref = isSafePaymentHref(paymentConfig.deunaLink) ? paymentConfig.deunaLink : '';
  const payphoneHref = isSafePaymentHref(paymentConfig.payphoneLink)
    ? paymentConfig.payphoneLink
    : '';
  const paypalHref = isSafePaymentHref(paymentConfig.paypalLink) ? paymentConfig.paypalLink : '';
  const cardHref = isSafePaymentHref(paymentConfig.cardLinkUrl) ? paymentConfig.cardLinkUrl : '';

  const isVerified = paymentRecord?.status === 'verified';

  return (
    <div
      className={`rounded-xl border border-[#2e84f0]/60 bg-[#08204f] ${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-4'
      } text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-[#eef7ff] flex items-center gap-1.5">
          {method === 'deuna' ? (
            <Smartphone className="w-4 h-4 text-[#5cd1ff]" />
          ) : method === 'transferencia' ? (
            <Building2 className="w-4 h-4 text-[#5cd1ff]" />
          ) : method === 'paypal' ? (
            <Wallet className="w-4 h-4 text-[#5cd1ff]" />
          ) : (
            <CreditCard className="w-4 h-4 text-[#5cd1ff]" />
          )}
          <span>Pago digital · {PAYMENT_METHODS[method].label}</span>
        </p>

        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Method-specific payment instructions */}
      {!isVerified && (
        <div className="space-y-2.5">
          <div className="rounded-lg border border-[#f59e0b]/60 bg-[#2b1d05] px-3 py-2 flex items-start gap-2 text-[11px] text-[#ffe6a7]">
            <Camera className="w-3.5 h-3.5 text-[#fbbf24] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Guarda captura de pantalla</strong> del comprobante y de tu código{' '}
              <span className="font-mono text-[#fde68a]">#{order.orderCode}</span> como respaldo.
            </p>
          </div>
          {method === 'deuna' && (
            <div className="rounded-lg border border-[#1f56b5] bg-[#061c45] p-3 space-y-2.5">
              {hasConfiguredDeunaDetails(paymentConfig) ? (
                <>
                  {hasQr && (
                    <div className="flex flex-col items-center gap-2 py-1">
                      <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-xl bg-white p-2 border border-[#5cd1ff]/50 overflow-hidden">
                        <ResilientImage
                          src={paymentConfig.deunaQrUrl}
                          alt="Código QR Deuna! para pago"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <span className="text-[11px] text-[#96c9f7] inline-flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Escanea desde tu app Deuna! · Total: {formatMxn(order.totalMxn)}</span>
                      </span>
                    </div>
                  )}

                  {paymentConfig.deunaHolder && (
                    <CopyRow
                      label="Titular"
                      value={paymentConfig.deunaHolder}
                      copied={copiedKey === 'deunaHolder'}
                      onCopy={() => void handleCopy('deunaHolder', paymentConfig.deunaHolder)}
                    />
                  )}
                  {paymentConfig.deunaPhone && (
                    <CopyRow
                      label="Celular / ID Deuna!"
                      value={paymentConfig.deunaPhone}
                      mono
                      copied={copiedKey === 'deunaPhone'}
                      onCopy={() => void handleCopy('deunaPhone', paymentConfig.deunaPhone)}
                    />
                  )}
                  {deunaHref && (
                    <a
                      href={deunaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white font-bold transition-colors"
                    >
                      <span>Abrir enlace Deuna! · {formatMxn(order.totalMxn)}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </>
              ) : (
                <p className="text-[#a1d0f8] leading-relaxed">
                  Los datos de Deuna! están siendo actualizados por la tienda. Envía tu código{' '}
                  <strong className="font-mono text-[#eef7ff]">#{order.orderCode}</strong> al dueño para recibir el QR de pago.
                </p>
              )}
            </div>
          )}

          {method === 'transferencia' && (
            <div className="rounded-lg border border-[#1f56b5] bg-[#061c45] p-3 space-y-2.5">
              {activeBank ? (
                <>
                  {allBanks.length > 1 && (
                    <div className="space-y-1.5 pb-1">
                      <p className="text-[11px] font-semibold text-[#96c9f7]">
                        Elige el banco para transferir:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {allBanks.map((b) => {
                          const selected = b.id === activeBank.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setSelectedBankId(b.id)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#5cd1ff] bg-[#144091] text-white'
                                  : 'border-[#2359b3] bg-[#08204f] text-[#a1d0f8] hover:text-white'
                              }`}
                            >
                              {b.bankName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <CopyRow
                    label="Banco"
                    value={`${activeBank.bankName} · Cuenta ${
                      activeBank.accountType === 'corriente' ? 'corriente' : 'ahorros'
                    }`}
                    copied={copiedKey === `bankName-${activeBank.id}`}
                    onCopy={() =>
                      void handleCopy(
                        `bankName-${activeBank.id}`,
                        `${activeBank.bankName} (${activeBank.accountType})`,
                      )
                    }
                  />
                  <CopyRow
                    label="Número de cuenta"
                    value={activeBank.accountNumber}
                    mono
                    copied={copiedKey === `bankAcc-${activeBank.id}`}
                    onCopy={() =>
                      void handleCopy(`bankAcc-${activeBank.id}`, activeBank.accountNumber)
                    }
                  />
                  {activeBank.accountHolder && (
                    <CopyRow
                      label="Titular"
                      value={activeBank.accountHolder}
                      copied={copiedKey === `bankHolder-${activeBank.id}`}
                      onCopy={() =>
                        void handleCopy(`bankHolder-${activeBank.id}`, activeBank.accountHolder)
                      }
                    />
                  )}
                  {activeBank.holderId && (
                    <CopyRow
                      label="Cédula / RUC"
                      value={activeBank.holderId}
                      mono
                      copied={copiedKey === `bankId-${activeBank.id}`}
                      onCopy={() => void handleCopy(`bankId-${activeBank.id}`, activeBank.holderId)}
                    />
                  )}
                  {activeBank.email && (
                    <CopyRow
                      label="Correo para comprobante"
                      value={activeBank.email}
                      copied={copiedKey === `bankEmail-${activeBank.id}`}
                      onCopy={() => void handleCopy(`bankEmail-${activeBank.id}`, activeBank.email)}
                    />
                  )}
                  <CopyRow
                    label="Referencia sugerida"
                    value={order.orderCode}
                    mono
                    copied={copiedKey === 'orderRef'}
                    onCopy={() => void handleCopy('orderRef', order.orderCode)}
                  />
                  <p className="text-[11px] text-[#96c9f7] pt-1 border-t border-[#164391] leading-relaxed">
                    {activeBank.transferNote ||
                      'Aceptamos transferencias directas e interbancarias desde cualquier banco o cooperativa de Ecuador.'}
                  </p>
                </>
              ) : (
                <p className="text-[#a1d0f8] leading-relaxed">
                  Los datos bancarios se enviarán al confirmar tu pedido{' '}
                  <strong className="font-mono text-[#eef7ff]">#{order.orderCode}</strong> con el dueño por WhatsApp.
                </p>
              )}
            </div>
          )}

          {method === 'payphone' && (
            <div className="rounded-lg border border-[#1f56b5] bg-[#061c45] p-3 space-y-2.5">
              <p className="text-[#b0d9ff] leading-relaxed">{paymentConfig.payphoneNote}</p>
              {payphoneHref ? (
                <a
                  href={payphoneHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#ff5a00] hover:bg-[#ff6e20] text-white font-bold transition-colors"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Pagar {formatMxn(order.totalMxn)} con PayPhone</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <p className="text-[#96c9f7]">
                  El enlace PayPhone aún está pendiente de activar. Escribe al dueño indicando tu pedido #{order.orderCode}.
                </p>
              )}
            </div>
          )}

          {method === 'paypal' && (
            <div className="rounded-lg border border-[#1f56b5] bg-[#061c45] p-3 space-y-2.5">
              <p className="text-[#b0d9ff] leading-relaxed">{paymentConfig.paypalNote}</p>
              {paypalHref ? (
                <a
                  href={paypalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#0070ba] hover:bg-[#0b84d4] text-white font-bold transition-colors"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Pagar {formatMxn(order.totalMxn)} con PayPal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <p className="text-[#96c9f7]">
                  El enlace de PayPal aún no está configurado. Coordina con el dueño indicando #{order.orderCode}.
                </p>
              )}
            </div>
          )}

          {method === 'tarjeta' && (
            <div className="rounded-lg border border-[#1f56b5] bg-[#061c45] p-3 space-y-2.5">
              <p className="text-[#b0d9ff] leading-relaxed">
                {cardHref
                  ? 'Completa tu pago con tarjeta en la pasarela segura y registra el número de transacción abajo.'
                  : 'Te enviaremos el link seguro de pago con tarjeta para tu pedido #' + order.orderCode + '.'}
              </p>
              {cardHref && (
                <a
                  href={cardHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white font-bold transition-colors"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {paymentConfig.cardLinkLabel || 'Pagar con tarjeta'} · {formatMxn(order.totalMxn)}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {paymentConfig.digitalInstructions && (
            <p className="text-[11px] text-[#96c9f7] leading-relaxed">
              {paymentConfig.digitalInstructions}
            </p>
          )}
        </div>
      )}

      {/* Admin verification feedback */}
      {paymentRecord?.reviewNote && (
        <div
          className={`rounded-lg p-2.5 border text-[11px] ${
            isVerified
              ? 'bg-[#0b3a36] border-[#1f8a73] text-[#9bf5d1]'
              : 'bg-[#3b171c] border-[#a63a3a] text-[#ffd6d6]'
          }`}
        >
          <strong>Nota de revisión:</strong> {paymentRecord.reviewNote}
        </div>
      )}

      {/* Submit or update payment receipt reference */}
      {isVerified ? (
        <div className="flex items-center gap-2 text-[#7ef0a6] font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Comprobante <span className="font-mono">{paymentRecord.referenceCode}</span> verificado.
          </span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5 pt-2 border-t border-[#1d4da6]">
          <p className="font-semibold text-[#d4efff]">
            {paymentRecord?.status === 'submitted'
              ? 'Actualizar comprobante enviado'
              : 'Registrar número de comprobante / transacción'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              minLength={3}
              maxLength={BLUEPRINT_LIMITS.paymentRefMax}
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="N.º comprobante o ID pago *"
              className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs font-mono text-[#eef7ff] placeholder:font-sans placeholder:text-[#72a6db]"
            />
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.paymentTextMax}
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
              placeholder="Nombre del titular"
              className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
            />
          </div>
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.paymentReviewNoteMax}
            value={receiptNote}
            onChange={(e) => setReceiptNote(e.target.value)}
            placeholder="Nota opcional (ej. Banco origen u hora del pago)"
            className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
          />

          {errorMsg && (
            <p role="alert" className="text-[11px] text-[#ffa3a3]">
              {errorMsg}
            </p>
          )}
          {sentOk && (
            <p className="text-[11px] text-[#7ef0a6] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Comprobante enviado. Lo revisaremos muy pronto.</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {submitting
                ? 'Enviando...'
                : paymentRecord?.status === 'submitted'
                  ? 'Actualizar comprobante'
                  : 'Enviar comprobante para verificación'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}

function CopyRow({
  label,
  value,
  mono = false,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  mono?: boolean;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <div className="min-w-0">
        <span className="text-[10px] text-[#8bc3f5] block">{label}</span>
        <span className={`text-[#eef7ff] font-medium truncate block ${mono ? 'font-mono' : ''}`}>
          {value}
        </span>
      </div>
      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copiar ${label}`}
        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-md border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-[#d4efff] text-[11px] font-semibold shrink-0 cursor-pointer"
      >
        {copied ? (
          <Check className="w-3 h-3 text-[#7ef0a6]" />
        ) : (
          <Copy className="w-3 h-3 text-[#5cd1ff]" />
        )}
        <span>{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
    </div>
  );
}
