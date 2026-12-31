import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { DEFAULT_CATALOG, FRANCHISE_OPTIONS } from '../data/catalog';
import {
  downloadCatalogTemplateXlsx,
  exportCurrentCatalogXlsx,
  parseCatalogFile,
  type CatalogImportPreview,
} from '../lib/catalogSpreadsheet';
import { ADMIN_BOOTSTRAP_ACCOUNTS, ADMIN_BOOTSTRAP_EMAILS } from '../lib/firebase';
import {
  bulkUpdateProductImagesAdmin,
  bulkUpsertProductsAdmin,
  deleteProductAdmin,
  fetchAdminEmailRecords,
  fetchAdminRecords,
  fetchAllCustomRequestsAdmin,
  fetchAllCustomersAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  grantAdminByEmail,
  grantAdminByUid,
  isBootstrappedDeveloper,
  revokeAdminByEmail,
  revokeAdminByUid,
  saveProductAdmin,
  seedInitialCatalogAdmin,
  updateCustomRequestAdmin,
  updateOrderAdmin,
  updateUserPrivateInfoAdmin,
  uploadProductImageFileAdmin,
  type ProductInput,
} from '../lib/firestoreService';
import {
  isImgBbViewerUrl,
  normalizeKnownImageUrl,
  resolveImgBbBatch,
  resolveImgBbDirectUrl,
} from '../lib/imageResolver';
import { isDigitalPaymentMethod } from '../lib/payments';
import {
  CUSTOM_REQUEST_STATUS_META,
  EDITION_PREFERENCE_META,
  formatDateTimeEs,
  formatMxn,
  ORDER_STATUS_META,
  PAYMENT_METHODS,
} from '../lib/shipping';
import {
  BLUEPRINT_LIMITS,
  type AdminEmailRecord,
  type AdminRecord,
  type BankAccountEntry,
  type ConditionTag,
  type CustomerRecord,
  type CustomRequest,
  type AdminNotification,
  type CustomRequestStatus,
  type Franchise,
  type Order,
  type OrderStatus,
  type PaymentConfig,
  type Product,
  type StoreSettings,
} from '../types/store';
import { AdminAlertsTab } from './AdminAlertsTab';
import { AdminContactsTab } from './AdminContactsTab';
import { ResilientImage } from './ResilientImage';
import { SecurityConsoleTab, type ConsoleSubTab } from './SecurityConsoleTab';

export type AdminSection =
  | 'products'
  | 'orders'
  | 'requests'
  | 'customers'
  | 'alerts'
  | 'contacts'
  | 'access'
  | 'console';

interface AdminViewProps {
  onCatalogUpdated: () => Promise<void>;
  currentUser: User | null;
  onOwnAddressMaybeUpdated: () => void;
  notifications: AdminNotification[];
  storeSettings: StoreSettings;
  onStoreSettingsUpdated: (next: StoreSettings) => void;
  paymentConfig: PaymentConfig;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  bankAccounts: BankAccountEntry[];
  onBankAccountsUpdated: (next: BankAccountEntry[]) => void;
  initialSection?: AdminSection;
  initialSectionKey?: number;
}

interface CustomerDraft {
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  locked: boolean;
}

const CONDITION_TAGS: ConditionTag[] = [
  '',
  'Nuevo',
  'Últimas piezas',
  'Preventa',
  'Edición limitada',
];

const EMPTY_FORM: ProductInput = {
  sku: 'DT-NEW-007',
  name: '',
  franchise: 'Dragon Ball',
  line: 'Master Stars Collector',
  scale: 'Escala 1/8',
  heightCm: 22,
  material: 'PVC y ABS',
  priceMxn: 59,
  originalPriceMxn: 0,
  stock: 5,
  imageUrl: DEFAULT_CATALOG[0].imageUrl,
  conditionTag: 'Nuevo',
  description: '',
  featured: false,
  active: true,
};

export function AdminView({
  onCatalogUpdated,
  currentUser,
  onOwnAddressMaybeUpdated,
  notifications,
  storeSettings,
  onStoreSettingsUpdated,
  paymentConfig,
  onPaymentConfigUpdated,
  bankAccounts,
  onBankAccountsUpdated,
  initialSection = 'products',
  initialSectionKey = 0,
}: AdminViewProps) {
  const [section, setSection] = useState<AdminSection>(initialSection);
  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (initialSectionKey > 0) {
      setSection(initialSection);
    }
  }, [initialSection, initialSectionKey]);

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [consoleSubTab, setConsoleSubTab] = useState<ConsoleSubTab>('analysis');
  const [consoleSubTabKey, setConsoleSubTabKey] = useState(0);
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [editing, setEditing] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [form, setForm] = useState<ProductInput>(EMPTY_FORM);
  const [priceDraft, setPriceDraft] = useState(String(EMPTY_FORM.priceMxn));
  const [originalPriceDraft, setOriginalPriceDraft] = useState('');
  const [stockDraft, setStockDraft] = useState(String(EMPTY_FORM.stock));
  const [heightDraft, setHeightDraft] = useState(String(EMPTY_FORM.heightCm));
  const [formError, setFormError] = useState('');
  const [resolvingFormImage, setResolvingFormImage] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [importPreview, setImportPreview] = useState<CatalogImportPreview | null>(null);
  const [importingCatalog, setImportingCatalog] = useState(false);
  const [fixingImages, setFixingImages] = useState(false);
  const [fixProgress, setFixProgress] = useState<{ done: number; total: number } | null>(null);

  const [orderDrafts, setOrderDrafts] = useState<
    Record<string, { status: OrderStatus; trackingCode: string; notes: string }>
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);

  const [requestDrafts, setRequestDrafts] = useState<
    Record<
      string,
      {
        status: CustomRequestStatus;
        quotedPriceUsd: string;
        estimatedWeeks: string;
        adminNotes: string;
      }
    >
  >({});
  const [savingRequestId, setSavingRequestId] = useState<string | null>(null);

  const [customerDrafts, setCustomerDrafts] = useState<Record<string, CustomerDraft>>({});
  const [savingCustomerId, setSavingCustomerId] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [confirmRevokeUid, setConfirmRevokeUid] = useState<string | null>(null);

  const [newAccessEmail, setNewAccessEmail] = useState('');
  const [newAccessLabel, setNewAccessLabel] = useState('');
  const [savingAccessEmail, setSavingAccessEmail] = useState(false);
  const [confirmRevokeEmail, setConfirmRevokeEmail] = useState<string | null>(null);

  const canManageDevelopers = isBootstrappedDeveloper(currentUser);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [prods, ords, reqs, custs, admList, admEmailList] = await Promise.all([
        fetchAllProductsAdmin(),
        fetchAllOrdersAdmin(),
        fetchAllCustomRequestsAdmin(),
        fetchAllCustomersAdmin(),
        fetchAdminRecords().catch(() => [] as AdminRecord[]),
        fetchAdminEmailRecords().catch(() => [] as AdminEmailRecord[]),
      ]);
      setProducts(prods);
      setOrders(ords);
      setRequests(reqs);
      setCustomers(custs);
      setAdmins(admList);
      setAdminEmails(admEmailList);

      const drafts: Record<string, { status: OrderStatus; trackingCode: string; notes: string }> = {};
      ords.forEach((o) => {
        drafts[o.id] = {
          status: o.status,
          trackingCode: o.trackingCode,
          notes: o.notes,
        };
      });
      setOrderDrafts(drafts);

      const reqDraftMap: Record<
        string,
        {
          status: CustomRequestStatus;
          quotedPriceUsd: string;
          estimatedWeeks: string;
          adminNotes: string;
        }
      > = {};
      reqs.forEach((r) => {
        reqDraftMap[r.id] = {
          status: r.status,
          quotedPriceUsd: r.quotedPriceUsd > 0 ? String(r.quotedPriceUsd) : '',
          estimatedWeeks: r.estimatedWeeks,
          adminNotes: r.adminNotes,
        };
      });
      setRequestDrafts(reqDraftMap);

      const custDraftMap: Record<string, CustomerDraft> = {};
      custs.forEach((c) => {
        custDraftMap[c.userId] = {
          recipientName: c.recipientName,
          phone: c.phone,
          address: c.address,
          city: c.city,
          state: c.state,
          postalCode: c.postalCode,
          locked: c.locked,
        };
      });
      setCustomerDrafts(custDraftMap);
    } catch {
      setErrorMsg('No se pudieron cargar los datos de administración.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleSeed = async () => {
    setSeeding(true);
    setErrorMsg('');
    try {
      const count = await seedInitialCatalogAdmin();
      await loadData();
      await onCatalogUpdated();
      flash(
        count > 0
          ? `Se publicaron ${count} figuras iniciales en Firestore.`
          : 'El catálogo en Firestore ya contiene productos.',
      );
    } catch {
      setErrorMsg('Error al publicar el catálogo inicial.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingExcel(true);
    setErrorMsg('');
    try {
      await downloadCatalogTemplateXlsx();
      flash('Plantilla Excel (.xlsx) descargada.');
    } catch {
      setErrorMsg('No se pudo generar la plantilla de Excel.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleExportCatalog = async () => {
    setDownloadingExcel(true);
    setErrorMsg('');
    try {
      await exportCurrentCatalogXlsx(products);
      flash(`Catálogo exportado (${products.length} figuras).`);
    } catch {
      setErrorMsg('No se pudo exportar el catálogo a Excel.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleSelectImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParsingFile(true);
    setErrorMsg('');
    setImportPreview(null);
    try {
      const preview = await parseCatalogFile(file, products);
      // Normalize Drive links & auto-resolve any ibb.co viewer links into direct i.ibb.co HD URLs
      preview.validRows.forEach((r) => {
        r.product.imageUrl = normalizeKnownImageUrl(r.product.imageUrl);
      });
      const resolvedMap = await resolveImgBbBatch(preview.validRows.map((r) => r.product));
      resolvedMap.forEach((directUrl, prod) => {
        prod.imageUrl = directUrl;
      });
      setImportPreview(preview);
      setEditing(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo leer el archivo. Revisa el formato.',
      );
    } finally {
      setParsingFile(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    setImportingCatalog(true);
    setErrorMsg('');
    try {
      const result = await bulkUpsertProductsAdmin(
        importPreview.validRows.map((r) => r.product),
        products,
      );
      setImportPreview(null);
      await loadData();
      await onCatalogUpdated();
      flash(
        `Importación completada: ${result.created} nuevas y ${result.updated} actualizadas en Firebase.`,
      );
    } catch {
      setErrorMsg('No se pudieron subir las figuras a Firebase. Revisa los datos e intenta de nuevo.');
    } finally {
      setImportingCatalog(false);
    }
  };

  const ibbProducts = products.filter((p) => isImgBbViewerUrl(p.imageUrl));

  const handleFixIbbImages = async () => {
    if (ibbProducts.length === 0) return;
    setFixingImages(true);
    setFixProgress({ done: 0, total: ibbProducts.length });
    setErrorMsg('');
    try {
      const resolvedMap = await resolveImgBbBatch(ibbProducts, (done, total) => {
        setFixProgress({ done, total });
      });
      const updates: { id: string; imageUrl: string }[] = [];
      resolvedMap.forEach((directUrl, prod) => {
        updates.push({ id: prod.id, imageUrl: directUrl });
      });
      if (updates.length === 0) {
        setErrorMsg(
          'No se pudieron convertir los enlaces ibb.co en este momento. Intenta de nuevo desde la vista previa de desarrollo.',
        );
        return;
      }
      const savedCount = await bulkUpdateProductImagesAdmin(updates);
      await loadData();
      await onCatalogUpdated();
      const pending = ibbProducts.length - savedCount;
      flash(
        pending > 0
          ? `Se corrigieron ${savedCount} fotos en Firebase (${pending} no respondieron; puedes reintentar).`
          : `¡${savedCount} fotos convertidas a enlace directo y guardadas permanentemente en Firebase!`,
      );
    } catch {
      setErrorMsg('No se pudieron guardar las fotos actualizadas en Firebase.');
    } finally {
      setFixingImages(false);
      setFixProgress(null);
    }
  };

  useEffect(() => {
    if (!editing) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !savingProduct) {
        setEditing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editing, savingProduct]);

  const parseDraftDecimal = (raw: string): number => {
    const cleaned = raw.trim().replace(',', '.').replace(/[^0-9.-]/g, '');
    if (!cleaned) return Number.NaN;
    return Number(cleaned);
  };

  const openNewProduct = () => {
    const nextSku = `DT-FIG-${String(products.length + 1).padStart(3, '0')}`;
    setForm({
      ...EMPTY_FORM,
      sku: nextSku,
    });
    setPriceDraft(String(EMPTY_FORM.priceMxn));
    setOriginalPriceDraft('');
    setStockDraft(String(EMPTY_FORM.stock));
    setHeightDraft(String(EMPTY_FORM.heightCm));
    setFormError('');
    setIsEditMode(false);
    setEditing(true);
    setErrorMsg('');
  };

  const openEditProduct = (p: Product) => {
    setForm({
      id: p.id,
      sku: p.sku,
      name: p.name,
      franchise: p.franchise,
      line: p.line,
      scale: p.scale,
      heightCm: p.heightCm,
      material: p.material,
      priceMxn: p.priceMxn,
      originalPriceMxn: p.originalPriceMxn,
      stock: p.stock,
      imageUrl: p.imageUrl,
      conditionTag: p.conditionTag,
      description: p.description,
      featured: p.featured,
      active: p.active,
    });
    setPriceDraft(String(p.priceMxn));
    setOriginalPriceDraft(p.originalPriceMxn > 0 ? String(p.originalPriceMxn) : '');
    setStockDraft(String(p.stock));
    setHeightDraft(String(p.heightCm));
    setFormError('');
    setIsEditMode(true);
    setEditing(true);
    setErrorMsg('');
  };

  const handleNormalizeFormImageUrl = async (rawUrl: string): Promise<string> => {
    const normalized = normalizeKnownImageUrl(rawUrl);
    if (isImgBbViewerUrl(normalized)) {
      setResolvingFormImage(true);
      try {
        const direct = await resolveImgBbDirectUrl(normalized);
        if (direct) {
          setForm((prev) => ({ ...prev, imageUrl: direct }));
          return direct;
        }
      } finally {
        setResolvingFormImage(false);
      }
    }
    if (normalized !== rawUrl) {
      setForm((prev) => ({ ...prev, imageUrl: normalized }));
    }
    return normalized;
  };

  const handleUploadProductPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setUploadingPhoto(true);
    try {
      const fbUrl = await uploadProductImageFileAdmin(file, form.sku);
      setForm((prev) => ({ ...prev, imageUrl: fbUrl }));
    } catch (err) {
      setFormError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo subir la foto a Firebase. Intenta con otro archivo JPG, PNG o WebP.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setErrorMsg('');

    const parsedPrice = parseDraftDecimal(priceDraft);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 100000) {
      setFormError('Escribe un precio USD válido mayor a 0 (ej. 35 o 35.50).');
      return;
    }

    const parsedOriginal = originalPriceDraft.trim() ? parseDraftDecimal(originalPriceDraft) : 0;
    if (!Number.isFinite(parsedOriginal) || parsedOriginal < 0 || parsedOriginal > 100000) {
      setFormError('El precio tachado debe ser un número válido (o déjalo vacío).');
      return;
    }

    const parsedStock = parseDraftDecimal(stockDraft);
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 5000) {
      setFormError('El stock debe ser un número entero entre 0 y 5,000.');
      return;
    }

    const parsedHeight = heightDraft.trim() ? parseDraftDecimal(heightDraft) : 20;
    if (!Number.isFinite(parsedHeight) || parsedHeight <= 0 || parsedHeight > 150) {
      setFormError('La altura (cm) debe ser mayor a 0 y menor o igual a 150 (ej. 22 o 22.5).');
      return;
    }

    setSavingProduct(true);
    try {
      const finalImageUrl = await handleNormalizeFormImageUrl(form.imageUrl);
      const nextPayload: ProductInput = {
        ...form,
        imageUrl: finalImageUrl,
        priceMxn: Math.round(parsedPrice * 100) / 100,
        originalPriceMxn: Math.round(parsedOriginal * 100) / 100,
        stock: Math.floor(parsedStock),
        heightCm: Math.round(parsedHeight * 100) / 100,
      };
      await saveProductAdmin(nextPayload, isEditMode);
      setEditing(false);
      setFormError('');
      await loadData();
      await onCatalogUpdated();
      flash(isEditMode ? 'Figura actualizada en Firestore.' : 'Nueva figura agregada al catálogo.');
    } catch (err) {
      let friendly = 'No se pudo guardar la figura. Revisa los campos obligatorios.';
      if (err instanceof Error) {
        if (!err.message.startsWith('{')) {
          friendly = err.message;
        } else {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
              friendly =
                'Firebase rechazó el cambio (revisa que tu sesión de administrador esté activa y los campos cumplan el formato).';
            }
          } catch {
            // keep default Spanish message
          }
        }
      }
      setFormError(friendly);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setErrorMsg('');
    try {
      await deleteProductAdmin(id);
      setConfirmDeleteId(null);
      await loadData();
      await onCatalogUpdated();
      flash('Figura eliminada de Firestore.');
    } catch {
      setErrorMsg('No se pudo eliminar la figura.');
    }
  };

  const handleSaveOrder = async (orderId: string) => {
    const draft = orderDrafts[orderId];
    if (!draft) return;
    setSavingOrderId(orderId);
    setErrorMsg('');
    try {
      await updateOrderAdmin(orderId, draft.status, draft.trackingCode, draft.notes);
      await loadData();
      flash('Estado del pedido actualizado.');
    } catch {
      setErrorMsg('No se pudo actualizar el pedido.');
    } finally {
      setSavingOrderId(null);
    }
  };

  const openConsolePayments = () => {
    setConsoleSubTab('payments');
    setConsoleSubTabKey((k) => k + 1);
    setSection('console');
  };

  const handleSaveRequest = async (requestId: string) => {
    const draft = requestDrafts[requestId];
    if (!draft) return;
    setSavingRequestId(requestId);
    setErrorMsg('');
    try {
      const quoteVal = draft.quotedPriceUsd.trim() === '' ? 0 : Number(draft.quotedPriceUsd);
      await updateCustomRequestAdmin(
        requestId,
        draft.status,
        Number.isNaN(quoteVal) ? 0 : quoteVal,
        draft.estimatedWeeks,
        draft.adminNotes,
      );
      await loadData();
      flash('Solicitud bajo pedido actualizada.');
    } catch {
      setErrorMsg('No se pudo actualizar la solicitud bajo pedido.');
    } finally {
      setSavingRequestId(null);
    }
  };

  const handleSaveCustomer = async (userId: string) => {
    const draft = customerDrafts[userId];
    if (!draft) return;
    setSavingCustomerId(userId);
    setErrorMsg('');
    try {
      await updateUserPrivateInfoAdmin(userId, draft);
      await loadData();
      if (currentUser?.uid === userId) {
        onOwnAddressMaybeUpdated();
      }
      flash(
        draft.locked
          ? 'Datos del cliente actualizados y protegidos.'
          : 'Datos del cliente actualizados y desbloqueados.',
      );
    } catch {
      setErrorMsg('No se pudieron actualizar los datos del cliente.');
    } finally {
      setSavingCustomerId(null);
    }
  };

  const handleCopyUid = (uid: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(uid);
      setCopiedUid(uid);
      window.setTimeout(() => setCopiedUid(null), 1800);
    }
  };

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAdmin(true);
    setErrorMsg('');
    try {
      await grantAdminByUid(newAdminUid, newAdminEmail);
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadData();
      flash('Desarrollador autorizado agregado.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo autorizar al desarrollador. Verifica el UID y correo.',
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRevokeAdmin = async (uid: string) => {
    setErrorMsg('');
    try {
      await revokeAdminByUid(uid);
      setConfirmRevokeUid(null);
      await loadData();
      flash('Acceso de desarrollador revocado.');
    } catch {
      setErrorMsg('No se pudo revocar el acceso de desarrollador.');
    }
  };

  const handleGrantAccessEmail = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAccessEmail(true);
    setErrorMsg('');
    try {
      const added = await grantAdminByEmail(newAccessEmail, newAccessLabel);
      setNewAccessEmail('');
      setNewAccessLabel('');
      await loadData();
      flash(`Acceso total activado para ${added.email}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo agregar el correo. Revisa que esté bien escrito y que tu cuenta sea principal.',
      );
    } finally {
      setSavingAccessEmail(false);
    }
  };

  const handleRevokeAccessEmail = async (email: string) => {
    setErrorMsg('');
    try {
      await revokeAdminByEmail(email);
      setConfirmRevokeEmail(null);
      await loadData();
      flash(`Acceso total revocado para ${email}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo quitar el acceso de ese correo.',
      );
    }
  };

  const isConsoleView = section === 'console';

  return (
    <div className={isConsoleView ? 'bg-black min-h-[calc(100dvh-4rem)]' : ''}>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div
          className={`flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b ${
            isConsoleView ? 'border-[#222222]' : 'border-[#1e4fa8]'
          }`}
        >
          <div>
            <p
              className={`text-xs font-semibold tracking-wide mb-1.5 ${
                isConsoleView ? 'text-[#a3a3a3]' : 'text-[#5cd1ff]'
              }`}
            >
              {isConsoleView ? 'Sistema de seguridad · Consola' : 'Administración · Firestore'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#f5f5f5] tracking-tight">
              {isConsoleView ? 'Consola de seguridad' : 'Panel de tienda'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex flex-wrap p-1 rounded-lg border gap-0.5 ${
                isConsoleView
                  ? 'bg-[#080808] border-[#262626]'
                  : 'bg-[#0c3070] border-[#2157b3]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSection('products')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  section === 'products'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                Figuras ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setSection('orders')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  section === 'orders'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                Pedidos ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setSection('requests')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  section === 'requests'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                Bajo pedido ({requests.length})
              </button>
              <button
                type="button"
                onClick={() => setSection('customers')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  section === 'customers'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                Clientes ({customers.length})
              </button>
              <button
                type="button"
                onClick={() => setSection('alerts')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  section === 'alerts'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                <span>Alertas</span>
                <span
                  className={`tabular-nums ${
                    unreadNotifCount > 0 ? 'text-[#7ef0a6] font-bold' : 'opacity-80'
                  }`}
                >
                  ({unreadNotifCount > 0 ? `${unreadNotifCount} nuevas` : notifications.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSection('contacts')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  section === 'contacts'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                Contactos y redes
              </button>
              <button
                type="button"
                onClick={() => setSection('access')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  section === 'access'
                    ? 'bg-[#1558d6] text-[#eef7ff]'
                    : isConsoleView
                      ? 'text-[#a3a3a3] hover:text-white'
                      : 'text-[#b0d9ff]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Accesos ({ADMIN_BOOTSTRAP_EMAILS.length + adminEmails.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSection('console')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  section === 'console'
                    ? 'bg-[#171717] text-white border border-[#3a3a3a]'
                    : 'text-[#ff5cae] hover:text-[#eef7ff]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Consola</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              aria-label="Recargar panel"
              className={`w-9 h-9 rounded-lg border flex items-center justify-center text-[#eef7ff] cursor-pointer ${
                isConsoleView
                  ? 'border-[#262626] bg-[#0a0a0a] hover:bg-[#171717]'
                  : 'border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091]'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs font-medium text-[#7ef0a6] flex items-center gap-2 ${
              isConsoleView
                ? 'bg-[#070707] border-[#1f3d33]'
                : 'bg-[#0b3a36] border-[#1f7a68]'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs text-[#ffa3a3] ${
              isConsoleView
                ? 'bg-[#0a0506] border-[#4a1c24]'
                : 'bg-[#3b171c] border-[#a63a3a]'
            }`}
          >
            {errorMsg}
          </div>
        )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#a1d0f8]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Cargando base de datos...</span>
        </div>
      ) : section === 'console' ? (
        <SecurityConsoleTab
          currentUser={currentUser}
          products={products}
          orders={orders}
          paymentConfig={paymentConfig}
          onPaymentConfigUpdated={onPaymentConfigUpdated}
          bankAccounts={bankAccounts}
          onBankAccountsUpdated={onBankAccountsUpdated}
          storeSettings={storeSettings}
          notifications={notifications}
          initialSubTab={consoleSubTab}
          initialSubTabKey={consoleSubTabKey}
          onFlash={flash}
          onError={setErrorMsg}
        />
      ) : section === 'contacts' ? (
        <AdminContactsTab
          storeSettings={storeSettings}
          onStoreSettingsUpdated={onStoreSettingsUpdated}
          onFlash={flash}
          onError={setErrorMsg}
        />
      ) : section === 'access' ? (
        <div className="mt-6 space-y-6">
          <div className="bg-[#08204f] border border-[#2157b3] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#eef7ff]">
                  Acceso total por correo electrónico
                </h2>
                <p className="text-xs text-[#b0d9ff] leading-relaxed">
                  Escribe el correo de la persona que quieras autorizar. Cuando entre con ese correo verificado (por ejemplo con Google), tendrá acceso completo al <strong className="text-[#eef7ff]">Panel de tienda</strong> y a la <strong className="text-[#eef7ff]">Consola de seguridad</strong> (figuras, pedidos, bajo pedido, clientes, alertas, contactos y pagos).
                </p>
              </div>
            </div>

            {canManageDevelopers ? (
              <form
                onSubmit={(e) => void handleGrantAccessEmail(e)}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-[#061c45] border border-[#1e4fa8] items-end"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                    Correo electrónico a autorizar
                  </label>
                  <input
                    type="email"
                    required
                    minLength={BLUEPRINT_LIMITS.adminEmailMin}
                    maxLength={BLUEPRINT_LIMITS.adminEmailMax}
                    value={newAccessEmail}
                    onChange={(e) => setNewAccessEmail(e.target.value)}
                    placeholder="ejemplo@gmail.com"
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#041436] text-xs text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#5cd1ff]"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                    Etiqueta o nombre (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.adminEmailLabelMax}
                    value={newAccessLabel}
                    onChange={(e) => setNewAccessLabel(e.target.value)}
                    placeholder="Ej. Propietario de la tienda, Socio"
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#041436] text-xs text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#5cd1ff]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={savingAccessEmail}
                    className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {savingAccessEmail ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>{savingAccessEmail ? 'Guardando...' : 'Dar acceso total'}</span>
                  </button>
                </div>
                <p className="sm:col-span-12 text-[11px] text-[#96c9f7]">
                  Si esa persona ya tenía la tienda abierta, solo debe recargar la página o volver a iniciar sesión con ese correo exacto. Si la Consola de seguridad ya tiene clave maestra, compártesela para que pueda desbloquearla.
                </p>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-[#061c45] border border-[#1e4fa8] text-xs text-[#b0d9ff]">
                Tienes acceso total como administrador autorizado de la tienda. Por seguridad, solo la cuenta principal de <strong className="text-[#eef7ff]">soporte técnico y mantenimiento</strong> puede agregar o quitar correos de acceso.
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#96c9f7]">
                Soporte técnico y mantenimiento (cuenta principal)
              </p>
              <div className="divide-y divide-[#164391] border border-[#1e4fa8] rounded-lg bg-[#061c45]">
                {ADMIN_BOOTSTRAP_ACCOUNTS.map((account) => (
                  <div
                    key={account.email}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-[#eef7ff] break-all">{account.email}</p>
                      <p className="text-[11px] text-[#96c9f7]">{account.scope}</p>
                    </div>
                    <span className="shrink-0 text-[#5cd1ff] font-semibold">
                      {account.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#96c9f7]">
                Correos con acceso total agregados ({adminEmails.length})
              </p>
              {adminEmails.length === 0 ? (
                <div className="px-4 py-5 rounded-lg border border-dashed border-[#2157b3] bg-[#061c45] text-xs text-[#96c9f7] text-center">
                  Todavía no has agregado correos adicionales. Usa el formulario de arriba para dar acceso a alguien.
                </div>
              ) : (
                <div className="divide-y divide-[#164391] border border-[#1e4fa8] rounded-lg bg-[#061c45]">
                  {adminEmails.map((entry) => (
                    <div
                      key={entry.email}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#eef7ff] break-all">
                            {entry.email}
                          </span>
                          {entry.label && (
                            <span className="text-[11px] text-[#5cd1ff] font-medium">
                              · {entry.label}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#96c9f7]">
                          Panel completo + Consola de seguridad
                          {entry.createdAtMs > 0
                            ? ` · Agregado el ${formatDateTimeEs(entry.createdAtMs)}`
                            : ''}
                        </p>
                      </div>
                      {canManageDevelopers && (
                        <div>
                          {confirmRevokeEmail === entry.email ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRevokeAccessEmail(entry.email)}
                                className="px-2.5 py-1 rounded bg-[#b53636] hover:bg-[#cc3e3e] text-[#eef7ff] font-semibold cursor-pointer"
                              >
                                Quitar ahora
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeEmail(null)}
                                className="text-[#b0d9ff] hover:text-white cursor-pointer"
                              >
                                No
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeEmail(entry.email)}
                              className="inline-flex items-center gap-1 text-[#ff8f8f] hover:underline font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Quitar acceso</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-lg bg-[#05163a] border border-[#1a438f] text-[11px] text-[#b0d9ff] leading-relaxed">
              <strong className="text-[#eef7ff]">Importante:</strong> los correos agregados aquí tienen control total sobre la tienda y la consola de seguridad. La cuenta principal de <strong className="text-[#eef7ff]">soporte técnico y mantenimiento</strong> ({ADMIN_BOOTSTRAP_EMAILS.join(', ')}) permanece únicamente para soporte, actualizaciones y arreglo de errores técnicos, y no puede ser removida desde el panel. Si en algún momento necesitas retirar el acceso a un correo agregado, solo pulsa <strong className="text-[#eef7ff]">Quitar acceso</strong>.
            </div>
          </div>

          {/* Preserved legacy UID-based management inside a collapsed panel */}
          <details className="bg-[#08204f] border border-[#1e4fa8] rounded-xl group">
            <summary className="px-5 py-4 cursor-pointer list-none flex items-center justify-between gap-3 text-xs font-semibold text-[#b0d9ff] hover:text-[#eef7ff]">
              <span>Avanzado: autorizaciones por UID (método anterior · {admins.length})</span>
              <span className="text-[#5cd1ff] text-[11px] group-open:hidden">Mostrar</span>
              <span className="text-[#5cd1ff] text-[11px] hidden group-open:inline">Ocultar</span>
            </summary>
            <div className="px-5 pb-5 pt-2 space-y-4 border-t border-[#164391]">
              {admins.length === 0 ? (
                <p className="text-xs text-[#96c9f7]">
                  No hay registros por UID. Usa el método por correo de arriba (es más simple y funciona antes de que la persona entre por primera vez).
                </p>
              ) : (
                <div className="divide-y divide-[#164391] border border-[#1e4fa8] rounded-lg bg-[#061c45]">
                  {admins.map((adm) => (
                    <div
                      key={adm.userId}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#eef7ff]">{adm.email}</span>
                        <span className="ml-2 font-mono text-[11px] text-[#96c9f7]">
                          {adm.userId}
                        </span>
                      </div>
                      {canManageDevelopers && (
                        <div>
                          {confirmRevokeUid === adm.userId ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRevokeAdmin(adm.userId)}
                                className="px-2.5 py-1 rounded bg-[#b53636] text-[#eef7ff] font-semibold cursor-pointer"
                              >
                                Revocar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeUid(null)}
                                className="text-[#b0d9ff] cursor-pointer"
                              >
                                No
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeUid(adm.userId)}
                              className="text-[#ff8f8f] hover:underline font-medium cursor-pointer"
                            >
                              Quitar acceso
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canManageDevelopers && (
                <form
                  onSubmit={handleGrantAdmin}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                      UID del usuario
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={128}
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="Pega el UID desde Clientes"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                      Correo verificado
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={200}
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="dev@gmail.com"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={savingAdmin}
                      className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[#38bdf8] bg-[#0c2d6e] hover:bg-[#144091] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingAdmin ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5 text-[#5cd1ff]" />
                      )}
                      <span>Autorizar</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </details>
        </div>
      ) : section === 'alerts' ? (
        <AdminAlertsTab
          notifications={notifications}
          currentEmail={currentUser?.email || ''}
          storeSettings={storeSettings}
          onStoreSettingsUpdated={onStoreSettingsUpdated}
          onGoToSection={(next) => setSection(next)}
          onFlash={flash}
          onError={setErrorMsg}
        />
      ) : section === 'products' ? (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#b0d9ff]">
              Gestiona inventario, precios y visibilidad en{' '}
              <span className="font-mono text-xs text-[#5cd1ff]">products</span> o carga lotes desde Excel / CSV.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => void handleSelectImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={downloadingExcel}
                onClick={() => void handleDownloadTemplate()}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {downloadingExcel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#5cd1ff]" />
                )}
                <span>Plantilla Excel (.xlsx)</span>
              </button>
              {products.length > 0 && (
                <button
                  type="button"
                  disabled={downloadingExcel}
                  onClick={() => void handleExportCatalog()}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-[#d4efff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-[#5cd1ff]" />
                  <span>Exportar</span>
                </button>
              )}
              <button
                type="button"
                disabled={parsingFile || importingCatalog}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-[#38bdf8] bg-[#0c2d6e] hover:bg-[#144091] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {parsingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#5cd1ff]" />
                )}
                <span>{parsingFile ? 'Leyendo...' : 'Importar Excel / CSV'}</span>
              </button>
              {products.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeed()}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-[#2864c4] bg-[#08204f] hover:bg-[#144091] text-[#d4efff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {seeding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5 text-[#5cd1ff]" />
                  )}
                  <span>Publicar 6 base</span>
                </button>
              )}
              <button
                type="button"
                onClick={openNewProduct}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva figura</span>
              </button>
            </div>
          </div>

          {ibbProducts.length > 0 && (
            <div className="bg-[#08204f] border border-[#38bdf8] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ImageIcon className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <p className="font-semibold text-[#eef7ff]">
                    {ibbProducts.length}{' '}
                    {ibbProducts.length === 1 ? 'figura usa' : 'figuras usan'} enlace de página{' '}
                    <span className="font-mono text-[#5cd1ff]">ibb.co</span>
                  </p>
                  <p className="text-xs text-[#b0d9ff] mt-0.5">
                    Conviértelos automáticamente a enlaces directos HD (<span className="font-mono">i.ibb.co</span>) y guárdalos en Firebase para que se vean siempre en todos los dispositivos y en tu enlace compartido.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={fixingImages}
                onClick={() => void handleFixIbbImages()}
                className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {fixingImages ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      Corrigiendo{' '}
                      {fixProgress ? `${fixProgress.done}/${fixProgress.total}` : '...'}
                    </span>
                  </>
                ) : (
                  <span>Corregir {ibbProducts.length} fotos en Firebase</span>
                )}
              </button>
            </div>
          )}

          {/* Bulk Excel / CSV Import Preview */}
          {importPreview && (() => {
            const updateCount = importPreview.validRows.filter((r) => r.matchedExisting).length;
            const createCount = importPreview.validRows.length - updateCount;
            return (
              <div className="bg-[#08204f] border border-[#38bdf8] rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#1e4fa8]">
                  <div>
                    <p className="text-xs font-semibold text-[#5cd1ff] flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Vista previa ordenada · {importPreview.fileName}</span>
                    </p>
                    <p className="text-sm text-[#eef7ff] mt-1">
                      <strong className="text-[#7ef0a6]">{createCount} nuevas</strong> ·{' '}
                      <strong className="text-[#5cd1ff]">{updateCount} para actualizar</strong>
                      {importPreview.errors.length > 0 && (
                        <>
                          {' '}·{' '}
                          <strong className="text-[#ffa3a3]">
                            {importPreview.errors.length} con error (se omitirán)
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    aria-label="Cerrar vista previa"
                    className="p-1.5 text-[#96c9f7] hover:text-[#eef7ff] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {importPreview.errors.length > 0 && (
                  <div className="rounded-lg bg-[#3b171c] border border-[#a63a3a] p-3.5 space-y-1.5 max-h-40 overflow-y-auto">
                    <p className="text-xs font-semibold text-[#ffa3a3] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Filas con observaciones:</span>
                    </p>
                    {importPreview.errors.map((err) => (
                      <p key={`${err.rowNumber}-${err.label}`} className="text-xs text-[#ffd6d6]">
                        Fila {err.rowNumber} ({err.label}): {err.message}
                      </p>
                    ))}
                  </div>
                )}

                {importPreview.validRows.length > 0 && (
                  <div className="border border-[#1e4fa8] rounded-lg overflow-x-auto max-h-72 overflow-y-auto bg-[#061c45]">
                    <table className="w-full text-left text-xs min-w-[640px]">
                      <thead className="bg-[#0c2d6e] text-[#a1d0f8] sticky top-0">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Acción</th>
                          <th className="py-2 px-3 font-semibold">SKU asignado</th>
                          <th className="py-2 px-3 font-semibold">Nombre</th>
                          <th className="py-2 px-3 font-semibold">Franquicia</th>
                          <th className="py-2 px-3 font-semibold text-right">Precio USD</th>
                          <th className="py-2 px-3 font-semibold text-center">Stock</th>
                          <th className="py-2 px-3 font-semibold">Visible</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#164391]">
                        {importPreview.validRows.map(
                          ({ rowNumber, product: item, matchedExisting, autoGeneratedSku }) => (
                            <tr key={`${rowNumber}-${item.sku}`}>
                              <td
                                className={`py-2 px-3 font-semibold ${
                                  matchedExisting ? 'text-[#5cd1ff]' : 'text-[#7ef0a6]'
                                }`}
                              >
                                {matchedExisting ? 'Actualizar' : 'Nueva'}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#d4efff] whitespace-nowrap">
                                {item.sku}
                                {autoGeneratedSku && (
                                  <span className="ml-1.5 font-sans text-[10px] text-[#7ef0a6]">
                                    auto
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-[#eef7ff] truncate max-w-[220px]">
                                {item.name}
                              </td>
                              <td className="py-2 px-3 text-[#b0d9ff]">{item.franchise}</td>
                              <td className="py-2 px-3 text-right tabular-nums text-[#5cd1ff] font-semibold">
                                {formatMxn(item.priceMxn)}
                              </td>
                              <td className="py-2 px-3 text-center tabular-nums text-[#eef7ff]">
                                {item.stock}
                              </td>
                              <td className="py-2 px-3 text-[#a1d0f8]">
                                {item.active ? 'Sí' : 'Oculta'}
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={importingCatalog || importPreview.validRows.length === 0}
                    onClick={() => void handleConfirmImport()}
                    className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {importingCatalog && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {importingCatalog
                        ? 'Subiendo a Firebase...'
                        : `Subir ${importPreview.validRows.length} figuras a Firebase`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={importingCatalog}
                    onClick={() => setImportPreview(null)}
                    className="px-4 h-10 rounded-lg border border-[#2864c4] bg-[#0c2d6e] text-xs sm:text-sm text-[#d4efff] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Product Edit / Create Modal */}
          {editing && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="dt-product-modal-title"
              onClick={(e) => {
                if (e.target === e.currentTarget && !savingProduct) {
                  setEditing(false);
                }
              }}
              className="fixed inset-0 z-50 bg-[#020c21]/80 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
            >
              <form
                noValidate
                onSubmit={(e) => void handleSaveProduct(e)}
                className="w-full max-w-2xl my-auto bg-[#0c2d6e] border border-[#2e84f0] rounded-xl p-5 sm:p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[#1e4fa8] pb-3">
                  <div>
                    <h2
                      id="dt-product-modal-title"
                      className="font-display text-lg font-bold text-[#eef7ff]"
                    >
                      {isEditMode ? 'Editar figura' : 'Agregar nueva figura'}
                    </h2>
                    {isEditMode && (
                      <p className="text-xs text-[#96c9f7] truncate max-w-[420px]">
                        {form.name || form.sku}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingProduct}
                    onClick={() => setEditing(false)}
                    aria-label="Cerrar formulario"
                    className="p-2 rounded-lg text-[#b0d9ff] hover:text-[#eef7ff] hover:bg-[#123c8a] cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Live photo + URL editor right near the top for fast image swaps */}
                <div className="flex flex-col sm:flex-row items-start gap-3 p-3 rounded-lg bg-[#08204f] border border-[#2157b3]">
                  <div className="figure-stage w-24 h-24 rounded-lg overflow-hidden shrink-0 border border-[#2157b3]">
                    <ResilientImage
                      src={form.imageUrl.trim() || DEFAULT_CATALOG[0].imageUrl}
                      alt={form.name || 'Vista previa'}
                      className="w-full h-full object-contain p-1"
                    />
                  </div>
                  <div className="flex-1 w-full min-w-0">
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">
                      URL de imagen *
                    </label>
                    <input
                      type="url"
                      required
                      maxLength={BLUEPRINT_LIMITS.imageUrlMax}
                      value={form.imageUrl}
                      onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                      onBlur={() => {
                        const current = form.imageUrl.trim();
                        if (current && (isImgBbViewerUrl(current) || current.includes('drive.google.com'))) {
                          void handleNormalizeFormImageUrl(current);
                        }
                      }}
                      placeholder="https://i.ibb.co/... o https://i.postimg.cc/..."
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleUploadProductPhoto(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingPhoto || savingProduct}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md border border-[#2e84f0] bg-[#123c8a] hover:bg-[#1558d6] text-xs font-semibold text-[#eef7ff] cursor-pointer disabled:opacity-60"
                      >
                        {uploadingPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-[#5cd1ff]" />
                        )}
                        <span>
                          {uploadingPhoto ? 'Subiendo foto...' : 'Subir foto desde mi PC'}
                        </span>
                      </button>
                      <span className="text-[11px] text-[#96c9f7]">
                        {resolvingFormImage
                          ? 'Convirtiendo enlace...'
                          : 'Se guarda directo en Firebase (no depende de ImgBB).'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">SKU *</label>
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.skuMax}
                      value={form.sku}
                      onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Nombre *</label>
                    <input
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.nameMin}
                      maxLength={BLUEPRINT_LIMITS.nameMax}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">
                      Anime / Franquicia *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.franchiseMin}
                      maxLength={BLUEPRINT_LIMITS.franchiseMax}
                      list="dt-franchise-suggestions"
                      value={form.franchise}
                      onChange={(e) => setForm({ ...form, franchise: e.target.value })}
                      placeholder="Ej. My Dress-Up Darling"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                    <datalist id="dt-franchise-suggestions">
                      {Array.from(
                        new Set([...FRANCHISE_OPTIONS, ...products.map((p) => p.franchise.trim()).filter(Boolean)]),
                      )
                        .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
                        .map((f) => (
                          <option key={f} value={f} />
                        ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Precio USD *</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      placeholder="35.00"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm tabular-nums text-[#eef7ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Precio tachado</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={originalPriceDraft}
                      onChange={(e) => setOriginalPriceDraft(e.target.value)}
                      placeholder="Opcional"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm tabular-nums text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Stock *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={stockDraft}
                      onChange={(e) => setStockDraft(e.target.value)}
                      placeholder="1"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm tabular-nums text-[#eef7ff]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Línea</label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.lineMax}
                      value={form.line}
                      onChange={(e) => setForm({ ...form, line: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Escala</label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.scaleMax}
                      value={form.scale}
                      onChange={(e) => setForm({ ...form, scale: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Altura (cm)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={heightDraft}
                      onChange={(e) => setHeightDraft(e.target.value)}
                      placeholder="20"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm tabular-nums text-[#eef7ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#d4efff] mb-1">Etiqueta</label>
                    <select
                      value={form.conditionTag}
                      onChange={(e) => setForm({ ...form, conditionTag: e.target.value as ConditionTag })}
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                    >
                      {CONDITION_TAGS.map((t) => (
                        <option key={t || 'none'} value={t}>
                          {t || 'Sin etiqueta'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#d4efff] mb-1">Material</label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.materialMax}
                    value={form.material}
                    onChange={(e) => setForm({ ...form, material: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#d4efff] mb-1">Descripción *</label>
                  <textarea
                    required
                    rows={3}
                    minLength={BLUEPRINT_LIMITS.descriptionMin}
                    maxLength={BLUEPRINT_LIMITS.descriptionMax}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full p-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs text-[#d4efff]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="accent-[#38bdf8]"
                    />
                    <span>Mostrar primero (destacada)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm({ ...form, active: e.target.checked })}
                      className="accent-[#38bdf8]"
                    />
                    <span>Visible en tienda pública</span>
                  </label>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-[#3b171c] border border-[#a63a3a] text-xs text-[#ffa3a3] flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-[#1e4fa8] flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingProduct || resolvingFormImage || uploadingPhoto}
                    className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {(savingProduct || resolvingFormImage || uploadingPhoto) && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {uploadingPhoto
                        ? 'Subiendo foto...'
                        : resolvingFormImage
                          ? 'Convirtiendo foto...'
                          : savingProduct
                            ? 'Guardando...'
                            : isEditMode
                              ? 'Guardar cambios'
                              : 'Crear figura'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={savingProduct}
                    onClick={() => setEditing(false)}
                    className="px-4 h-10 rounded-lg border border-[#2864c4] bg-[#08204f] text-sm text-[#d4efff] cursor-pointer disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Product Table */}
          {products.length === 0 ? (
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center text-sm text-[#b0d9ff]">
              La tienda está mostrando el catálogo base local. Usa{' '}
              <strong className="text-[#eef7ff]">“Publicar catálogo inicial (6 figuras)”</strong> para subirlo a Firestore y editarlo desde aquí.
            </div>
          ) : (() => {
            const q = productSearch.trim().toLowerCase();
            const filteredProducts = q
              ? products.filter(
                  (p) =>
                    p.name.toLowerCase().includes(q) ||
                    p.franchise.toLowerCase().includes(q) ||
                    p.sku.toLowerCase().includes(q),
                )
              : products;

            return (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-4 h-4 text-[#72a6db] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Buscar figura, anime o SKU..."
                      className="w-full h-9 pl-9 pr-8 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs sm:text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                    {productSearch && (
                      <button
                        type="button"
                        onClick={() => setProductSearch('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#96c9f7] hover:text-[#eef7ff] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#96c9f7]">
                    Mostrando {filteredProducts.length} de {products.length} figuras · Toca una figura o <strong className="text-[#eef7ff]">Editar</strong>
                  </p>
                </div>

                <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[620px]">
                    <thead className="bg-[#08204f] border-b border-[#1e4fa8] text-xs text-[#a1d0f8]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Figura</th>
                        <th className="py-3 px-3 font-semibold hidden md:table-cell">SKU</th>
                        <th className="py-3 px-3 font-semibold">Precio</th>
                        <th className="py-3 px-3 font-semibold">Stock</th>
                        <th className="py-3 px-3 font-semibold">Estado</th>
                        <th className="py-3 px-3 font-semibold text-right sticky right-0 bg-[#08204f]">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#164391]">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 px-4 text-center text-xs text-[#a1d0f8]">
                            No se encontraron figuras con “{productSearch}”.
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((p) => (
                          <tr key={p.id} className="group hover:bg-[#0f3478]">
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="flex items-center gap-3 text-left cursor-pointer w-full min-w-0"
                              >
                                <div className="figure-stage w-12 h-9 rounded overflow-hidden shrink-0">
                                  <ResilientImage src={p.imageUrl} alt={p.name} className="w-full h-full object-cover brightness-[1.04]" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#eef7ff] group-hover:text-[#5cd1ff] truncate max-w-[230px] sm:max-w-[260px]">
                                    {p.name}
                                  </p>
                                  <p className="text-xs text-[#96c9f7] truncate max-w-[230px] sm:max-w-[260px]">
                                    {p.franchise} · {p.scale}
                                  </p>
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-3 font-mono text-xs text-[#c7e7ff] hidden md:table-cell">
                              {p.sku}
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#5cd1ff] tabular-nums whitespace-nowrap">
                              {formatMxn(p.priceMxn)}
                            </td>
                            <td className="py-3 px-3 tabular-nums text-[#eef7ff]">{p.stock}</td>
                            <td className="py-3 px-3 text-xs text-[#a1d0f8] whitespace-nowrap">
                              {p.active ? 'Visible' : 'Oculta'}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap sticky right-0 bg-[#0c2d6e] group-hover:bg-[#0f3478]">
                              {confirmDeleteId === p.id ? (
                                <span className="inline-flex items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteProduct(p.id)}
                                    className="px-2.5 py-1 rounded bg-[#b53636] text-[#eef7ff] font-semibold cursor-pointer"
                                  >
                                    Eliminar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-[#b0d9ff] cursor-pointer"
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditProduct(p)}
                                    aria-label={`Editar ${p.name}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#2864c4] bg-[#08204f] hover:bg-[#1558d6] hover:border-[#38bdf8] text-xs font-semibold text-[#eef7ff] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(p.id)}
                                    aria-label={`Eliminar ${p.name}`}
                                    className="p-2 text-[#b0d9ff] hover:text-[#ff8f8f] cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      ) : section === 'orders' ? (
        <div className="mt-6 space-y-4">
          {orders.length === 0 ? (
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center text-sm text-[#b0d9ff]">
              Todavía no hay pedidos registrados en Firestore.
            </div>
          ) : (
            orders.map((o) => {
              const draft = orderDrafts[o.id] || {
                status: o.status,
                trackingCode: o.trackingCode,
                notes: o.notes,
              };
              return (
                <div
                  key={o.id}
                  className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#96c9f7]">
                        <span className="font-mono font-semibold text-[#eef7ff]">
                          #{o.orderCode}
                        </span>{' '}
                        · {formatDateTimeEs(o.createdAtMs)} · {o.recipientName} ({o.phone})
                      </p>
                      <p className="text-sm font-medium text-[#eef7ff] mt-1">{o.itemsSummary}</p>
                      <p className="text-xs text-[#a1d0f8] mt-0.5">
                        {o.address}, {o.city}, {o.state} C.P. {o.postalCode}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-[#5cd1ff] tabular-nums">
                      {formatMxn(o.totalMxn)}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-[#1d4da6] items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Estado
                      </label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [o.id]: { ...draft, status: e.target.value as OrderStatus },
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] text-xs bg-[#061c45] text-[#eef7ff]"
                      >
                        {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Número de guía
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.trackingMax}
                        value={draft.trackingCode}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [o.id]: { ...draft, trackingCode: e.target.value },
                          }))
                        }
                        placeholder="Ej. SER88291044"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs font-mono uppercase text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Nota
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.notesMax}
                        value={draft.notes}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [o.id]: { ...draft, notes: e.target.value },
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        disabled={savingOrderId === o.id}
                        onClick={() => void handleSaveOrder(o.id)}
                        className="w-full h-9 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {savingOrderId === o.id ? 'Guardando...' : 'Guardar'}
                      </button>
                    </div>
                  </div>

                  {isDigitalPaymentMethod(o.paymentMethod) && (
                    <div className="rounded-lg border border-[#1d4da6] bg-[#08204f] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                      <span className="text-[#d4efff] font-medium">
                        Pago digital:{' '}
                        <strong className="text-[#eef7ff]">
                          {PAYMENT_METHODS[o.paymentMethod].label}
                        </strong>
                        {' · '}
                        <span className="text-[#96c9f7]">
                          Revisión y comprobantes protegidos en la Consola
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={openConsolePayments}
                        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md bg-[#111111] hover:bg-[#1f1f1f] border border-[#3a3a3a] text-[#ff5cae] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Abrir en Consola → Pagos</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : section === 'requests' ? (
        <div className="mt-6 space-y-4">
          {requests.length === 0 ? (
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center text-sm text-[#b0d9ff]">
              Todavía no hay solicitudes bajo pedido registradas en Firestore.
            </div>
          ) : (
            requests.map((req) => {
              const draft = requestDrafts[req.id] ?? {
                status: req.status,
                quotedPriceUsd: req.quotedPriceUsd > 0 ? String(req.quotedPriceUsd) : '',
                estimatedWeeks: req.estimatedWeeks,
                adminNotes: req.adminNotes,
              };
              const safeUrl =
                req.referenceUrl.startsWith('https://') || req.referenceUrl.startsWith('http://');
              return (
                <div
                  key={req.id}
                  className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-[#1e4fa8]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#5cd1ff]">
                          {req.requestCode}
                        </span>
                        <span className="text-xs text-[#a1d0f8]">
                          · {formatDateTimeEs(req.createdAtMs)}
                        </span>
                        <span
                          className={`text-xs font-semibold ${CUSTOM_REQUEST_STATUS_META[req.status].textClass}`}
                        >
                          · {CUSTOM_REQUEST_STATUS_META[req.status].label}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#eef7ff] mt-1">
                        {req.characterName}{' '}
                        <span className="font-normal text-xs text-[#b0d9ff]">
                          — {req.animeSeries}
                          {req.brandLine ? ` · ${req.brandLine}` : ''}
                          {req.scaleOrSize ? ` · ${req.scaleOrSize}` : ''}
                          {` · Cant: ${req.quantity}`}
                        </span>
                      </h3>
                      <p className="text-xs text-[#b0d9ff] mt-1">
                        {req.contactName} ({req.phone}) · {req.city}, {req.province} ·{' '}
                        {EDITION_PREFERENCE_META[req.editionPreference].label}
                        {req.wantProtector ? ' · + Protector acrílico' : ''}
                      </p>
                      {req.notes && (
                        <p className="text-xs text-[#d4efff] mt-1.5 leading-relaxed">
                          Nota cliente: {req.notes}
                        </p>
                      )}
                      {safeUrl && (
                        <a
                          href={req.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#5cd1ff] hover:underline mt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Abrir enlace de referencia</span>
                        </a>
                      )}
                    </div>
                    <div className="sm:text-right shrink-0 text-xs">
                      <span className="block text-[#96c9f7]">Presupuesto cliente</span>
                      <span className="font-display text-sm font-bold text-[#eef7ff] tabular-nums">
                        {req.maxBudgetUsd > 0 ? formatMxn(req.maxBudgetUsd) : 'Sin tope'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Estado
                      </label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setRequestDrafts((prev) => ({
                            ...prev,
                            [req.id]: {
                              ...draft,
                              status: e.target.value as CustomRequestStatus,
                            },
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] text-xs bg-[#061c45] text-[#eef7ff]"
                      >
                        {(Object.keys(CUSTOM_REQUEST_STATUS_META) as CustomRequestStatus[]).map(
                          (st) => (
                            <option key={st} value={st}>
                              {CUSTOM_REQUEST_STATUS_META[st].label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Cotización USD
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        step="0.01"
                        value={draft.quotedPriceUsd}
                        onChange={(e) =>
                          setRequestDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, quotedPriceUsd: e.target.value },
                          }))
                        }
                        placeholder="0.00"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs tabular-nums text-[#eef7ff]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Tiempo est.
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.requestEtaMax}
                        value={draft.estimatedWeeks}
                        onChange={(e) =>
                          setRequestDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, estimatedWeeks: e.target.value },
                          }))
                        }
                        placeholder="3 a 4 semanas"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                        Respuesta al cliente
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.requestAdminNotesMax}
                        value={draft.adminNotes}
                        onChange={(e) =>
                          setRequestDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, adminNotes: e.target.value },
                          }))
                        }
                        placeholder="Incluye importación..."
                        className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        disabled={savingRequestId === req.id}
                        onClick={() => void handleSaveRequest(req.id)}
                        className="w-full h-9 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {savingRequestId === req.id ? 'Guardando...' : 'Guardar'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-sm text-[#b0d9ff]">
              Los datos personales y de envío quedan bloqueados en Firestore al guardarse por primera vez. Solo los desarrolladores autorizados pueden editarlos o desbloquearlos.
            </p>
          </div>

          {customers.length === 0 ? (
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center text-sm text-[#b0d9ff]">
              Todavía no hay clientes registrados con cuenta de Google.
            </div>
          ) : (
            <div className="space-y-4">
              {customers.map((c) => {
                const draft: CustomerDraft = customerDrafts[c.userId] ?? {
                  recipientName: c.recipientName,
                  phone: c.phone,
                  address: c.address,
                  city: c.city,
                  state: c.state,
                  postalCode: c.postalCode,
                  locked: c.locked,
                };
                const initial = (c.displayName || c.email || 'C').charAt(0).toUpperCase();
                return (
                  <div
                    key={c.userId}
                    className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1e4fa8]">
                      <div className="flex items-center gap-3 min-w-0">
                        {c.photoUrl ? (
                          <img
                            src={c.photoUrl}
                            alt={c.displayName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-[#2660bd] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#123c8a] border border-[#2660bd] flex items-center justify-center text-sm font-bold text-[#5cd1ff] shrink-0">
                            {initial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <h3 className="font-display text-sm font-bold text-[#eef7ff] truncate">
                              {c.displayName}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                c.locked ? 'text-[#7ef0a6]' : 'text-[#ffd27d]'
                              }`}
                            >
                              {c.locked ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                              <span>{c.locked ? 'Protegido' : 'Sin bloquear'}</span>
                            </span>
                          </div>
                          <p className="text-xs text-[#b0d9ff] truncate">
                            {c.email || 'Correo no registrado'}
                            {c.createdAtMs > 0 ? ` · Registro ${formatDateTimeEs(c.createdAtMs)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[11px] text-[#96c9f7] bg-[#061c45] border border-[#1e4fa8] rounded px-2 py-1">
                          {c.userId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyUid(c.userId)}
                          aria-label={`Copiar UID de ${c.displayName}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2660bd] bg-[#08204f] hover:bg-[#123c8a] text-[#d4efff] cursor-pointer"
                        >
                          {copiedUid === c.userId ? (
                            <>
                              <Check className="w-3 h-3 text-[#7ef0a6]" />
                              <span className="text-[#7ef0a6]">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>UID</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Destinatario
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.recipientNameMax}
                          value={draft.recipientName}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, recipientName: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Teléfono / WhatsApp
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.phoneMax}
                          value={draft.phone}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, phone: e.target.value },
                            }))
                          }
                          placeholder="099 000 0000"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff] placeholder:text-[#72a6db]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Código postal
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={10}
                          value={draft.postalCode}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: {
                                ...draft,
                                postalCode: e.target.value.replace(/\D/g, ''),
                              },
                            }))
                          }
                          placeholder="170150"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
                        />
                      </div>

                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Dirección (calle, número y sector)
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.addressMax}
                          value={draft.address}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, address: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Ciudad
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.cityMax}
                          value={draft.city}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, city: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-[#b0d9ff] mb-1">
                          Provincia
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.stateMax}
                          value={draft.state}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, state: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs text-[#eef7ff]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#1d4da6]">
                      <label className="inline-flex items-center gap-2 text-xs text-[#d4efff] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.locked}
                          onChange={(e) =>
                            setCustomerDrafts((prev) => ({
                              ...prev,
                              [c.userId]: { ...draft, locked: e.target.checked },
                            }))
                          }
                          className="accent-[#38bdf8]"
                        />
                        <span>
                          Mantener datos bloqueados (impide que el cliente los modifique)
                        </span>
                      </label>
                      <button
                        type="button"
                        disabled={!c.active || savingCustomerId === c.userId}
                        onClick={() => void handleSaveCustomer(c.userId)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {savingCustomerId === c.userId && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {savingCustomerId === c.userId ? 'Guardando...' : 'Guardar cambios'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Shortcut to dedicated Accesos tab */}
          <div className="bg-[#08204f] border border-[#2157b3] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-base font-bold text-[#eef7ff]">
                  Acceso total por correo electrónico
                </h2>
                <p className="text-xs text-[#b0d9ff] mt-0.5">
                  Ahora puedes dar o quitar acceso al panel completo y a la consola de seguridad escribiendo solo el correo (sin buscar el UID).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSection('access')}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Ir a Accesos ({ADMIN_BOOTSTRAP_EMAILS.length + adminEmails.length})</span>
            </button>
          </div>
        </div>
      )}
    </section>
    </div>
  );
}
