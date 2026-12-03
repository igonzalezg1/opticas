import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import {
  CreateProductPayload,
  MovementView,
  PRODUCT_GENDERS,
  PRODUCT_KINDS,
  ProductDetailView,
  ProductGender,
  ProductImage,
  ProductKind,
  ProductPayload,
  TryOnImage,
} from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { catalogApi } from '../../core/services/catalog-api';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { parseAmount, ProductFormError, validateProductForm } from '../../core/utils/catalog';
import { apiErrorCode, apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { parseFrameWidth, TRY_ON_KINDS } from '../../core/utils/try-on';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { ProductMovementRow } from '../../shared/components/product-movement-row/product-movement-row';
import { ProductPhotos } from '../../shared/components/product-photos/product-photos';
import { TryOnPhotos } from '../../shared/components/try-on-photos/try-on-photos';
import {
  ProductStockDialog,
  StockChange,
  StockMode,
} from '../../shared/components/product-stock-dialog/product-stock-dialog';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import type { CatalogParamList } from '../catalog.routes';

interface FormModel {
  kind: ProductKind;
  name: string;
  brand: string;
  model: string;
  color: string;
  size: string;
  material: string;
  shape: string;
  gender: ProductGender | '';
  description: string;
  sku: string;
  barcode: string;
  price: string;
  cost: string;
  tracksStock: boolean;
  published: boolean;
  active: boolean;
  initialBranchId: number;
  initialQuantity: string;
  initialMinimum: string;
}

const emptyForm = (): FormModel => ({
  kind: 'frame',
  name: '',
  brand: '',
  model: '',
  color: '',
  size: '',
  material: '',
  shape: '',
  gender: '',
  description: '',
  sku: '',
  barcode: '',
  price: '',
  cost: '',
  tracksStock: true,
  published: false,
  active: true,
  initialBranchId: 0,
  initialQuantity: '',
  initialMinimum: '',
});

const formOf = (product: ProductDetailView): FormModel => ({
  kind: product.kind,
  name: product.name,
  brand: product.brand ?? '',
  model: product.model ?? '',
  color: product.color ?? '',
  size: product.size ?? '',
  material: product.material ?? '',
  shape: product.shape ?? '',
  gender: product.gender ?? '',
  description: product.description ?? '',
  sku: product.sku ?? '',
  barcode: product.barcode ?? '',
  price: String(product.price),
  cost: product.cost != null ? String(product.cost) : '',
  tracksStock: product.tracksStock,
  published: product.published,
  active: product.active,
  initialBranchId: 0,
  initialQuantity: '',
  initialMinimum: '',
});

const OPTIONAL_TEXT = [
  'sku',
  'barcode',
  'brand',
  'model',
  'color',
  'size',
  'material',
  'shape',
  'description',
] as const;

/** Alta y edición de un producto, con sus fotos, existencia por sucursal y últimos movimientos. */
export function ProductPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const productId = useRoute<RouteProp<CatalogParamList, 'Product'>>().params?.id ?? null;
  const isNew = productId === null;
  const canEdit = user?.role === 'owner';
  const canMoveStock = ['owner', 'seller'].includes(user?.role ?? '');
  const canEditCost = user?.role === 'owner';

  const [form, setForm] = useState<FormModel>(emptyForm);
  const [product, setProduct] = useState<ProductDetailView | null>(null);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [tryOnFront, setTryOnFront] = useState<TryOnImage | null>(null);
  const [tryOnSide, setTryOnSide] = useState<TryOnImage | null>(null);
  const [frameWidth, setFrameWidth] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [movements, setMovements] = useState<MovementView[]>([]);
  const [opticaPublished, setOpticaPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<ProductFormError[]>([]);
  const [skuTaken, setSkuTaken] = useState(false);
  const [dialogMode, setDialogMode] = useState<StockMode | null>(null);
  const [dialogBranchId, setDialogBranchId] = useState<number | null>(null);

  const activeBranches = useMemo(() => branches.filter((branch) => branch.active), [branches]);
  const timezones = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.timezone])),
    [branches]
  );
  const visibleBranches = useMemo(() => {
    if (!product) return [];
    return user?.branchId == null
      ? product.branches
      : product.branches.filter((item) => item.branchId === user.branchId);
  }, [product, user?.branchId]);

  const set = <K extends keyof FormModel>(key: K, value: FormModel[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const loadMovements = useCallback((id: number) => {
    catalogApi
      .movements({ productId: id, limit: 8 })
      .then((page) => setMovements(page.items))
      .catch(() => setMovements([]));
  }, []);

  const apply = (detail: ProductDetailView) => {
    setProduct(detail);
    setImages(detail.images);
    setTryOnFront(detail.tryOn.front);
    setTryOnSide(detail.tryOn.side);
    setFrameWidth(detail.tryOn.frameWidthMm === null ? '' : String(detail.tryOn.frameWidthMm));
    setForm(formOf(detail));
  };

  useEffect(() => {
    let current = true;
    setLoading(true);
    setNotFound(false);
    setLoadError('');
    (async () => {
      try {
        const [loadedBranches, optica] = await Promise.all([
          api.branches(),
          api.optica().catch(() => null),
        ]);
        if (!current) return;
        setBranches(loadedBranches);
        setOpticaPublished(optica?.published ?? true);
        if (productId === null) {
          setForm({
            ...emptyForm(),
            initialBranchId:
              user?.branchId ?? loadedBranches.find((branch) => branch.active)?.id ?? 0,
          });
        } else {
          const detail = await catalogApi.product(productId);
          if (!current) return;
          apply(detail);
          loadMovements(productId);
        }
      } catch (reason) {
        if (!current) return;
        if (apiErrorStatus(reason) === 404) setNotFound(true);
        else setLoadError(apiErrorMessage(reason));
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => {
      current = false;
    };
  }, [productId, user?.branchId, loadMovements]);

  const has = (error: ProductFormError) => submitted && errors.includes(error);

  const payload = (): ProductPayload => {
    const result: ProductPayload = {
      kind: form.kind,
      name: form.name.trim(),
      price: parseAmount(form.price) ?? 0,
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      color: form.color.trim(),
      size: form.size.trim(),
      material: form.material.trim(),
      shape: form.shape.trim(),
      description: form.description.trim(),
      published: form.published,
      active: form.active,
      imageIds: images.map((image) => image.id),
      tryOnFrontImageId: tryOnFront?.id ?? null,
      tryOnSideImageId: tryOnSide?.id ?? null,
      frameWidthMm: parseFrameWidth(frameWidth) ?? null,
    };
    if (form.gender) result.gender = form.gender;
    if (isNew) result.tracksStock = form.tracksStock;
    if (canEditCost) {
      const cost = parseAmount(form.cost);
      if (cost !== null) result.cost = cost;
    }
    if (isNew) {
      for (const key of OPTIONAL_TEXT) {
        if (result[key] === '') delete result[key];
      }
    }
    return result;
  };

  const save = async () => {
    if (saving || !canEdit) return;
    setSubmitted(true);
    setFormError('');
    setSkuTaken(false);
    const found = validateProductForm(
      {
        kind: form.kind,
        name: form.name,
        price: form.price,
        cost: form.cost,
        tracksStock: isNew ? form.tracksStock : false,
        initialQuantity: form.initialQuantity,
        initialMinimum: form.initialMinimum,
      },
      canEditCost
    );
    setErrors(found);
    if (found.length > 0 || parseFrameWidth(frameWidth) === undefined) {
      setFormError(t('inventory.form.errors.required'));
      return;
    }
    setSaving(true);
    try {
      if (productId === null) {
        const create: CreateProductPayload = {
          ...payload(),
          kind: form.kind,
          name: form.name.trim(),
          price: parseAmount(form.price) ?? 0,
        };
        const quantity = form.initialQuantity.trim();
        if (form.tracksStock && (quantity !== '' || form.initialMinimum.trim() !== '')) {
          create.initialStock = {
            branchId: form.initialBranchId || undefined,
            quantity: Number(quantity || 0),
            minQuantity: form.initialMinimum.trim() ? Number(form.initialMinimum) : undefined,
          };
        }
        const created = await catalogApi.createProduct(create);
        toasts.success(t('inventory.toasts.created'));
        if (created.published && !opticaPublished) toasts.info(t('inventory.toasts.opticaHidden'));
        navigation.replace('Product', { id: created.id });
      } else {
        const updated = await catalogApi.updateProduct(productId, payload());
        apply(updated);
        setSubmitted(false);
        toasts.success(t('inventory.toasts.saved'));
        loadMovements(updated.id);
      }
    } catch (reason) {
      if (apiErrorCode(reason) === 'SKU_TAKEN') {
        setSkuTaken(true);
        setFormError(t('inventory.form.errors.SKU_TAKEN'));
      } else {
        setFormError(apiErrorMessage(reason));
      }
    } finally {
      setSaving(false);
    }
  };

  useLiveRefresh(
    ['stock.updated'],
    async () => {
      if (productId === null || loading) return;
      try {
        setProduct(await catalogApi.product(productId));
      } catch {
        // La existencia se ve al recargar.
      }
    },
    (event) => event.productId === productId
  );

  const openDialog = (mode: StockMode, branchId: number | null) => {
    setDialogBranchId(branchId);
    setDialogMode(mode);
  };

  const onStockSaved = async (change: StockChange) => {
    setDialogMode(null);
    toasts.success(
      t(change.mode === 'transfer' ? 'inventory.toasts.transferred' : 'inventory.toasts.stockSaved')
    );
    if (productId === null) return;
    try {
      setProduct(await catalogApi.product(productId));
    } catch {
      // La existencia se ve al volver a abrir el producto.
    }
    loadMovements(productId);
  };

  const title = isNew ? t('inventory.form.newTitle') : form.name || t('inventory.form.editTitle');
  const nameError = has('name') ? t('inventory.form.errors.name') : undefined;

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={loading || notFound ? t('inventory.form.editTitle') : title} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <ErrorNote message={loadError} />
            {loading ? (
              <Skeleton style={styles.skeleton} />
            ) : notFound ? (
              <Card style={styles.section}>
                <AppText variant="h3">{t('inventory.form.notFound')}</AppText>
                <AppText style={styles.muted}>{t('inventory.form.notFoundText')}</AppText>
              </Card>
            ) : loadError ? null : (
              <>
                {!canEdit ? (
                  <Card style={styles.note}>
                    <AppText style={styles.noteText}>{t('inventory.form.readOnly')}</AppText>
                  </Card>
                ) : null}

                <Card style={styles.section}>
                  <AppText variant="h3">{t('inventory.form.sections.basics')}</AppText>
                  <Select
                    label={t('inventory.form.kind')}
                    value={form.kind}
                    options={PRODUCT_KINDS.map((kind) => ({
                      value: kind,
                      label: t(`portal.kindsOne.${kind}`),
                    }))}
                    onChange={(kind) => set('kind', kind)}
                  />
                  <TextField
                    label={t('inventory.form.name')}
                    placeholder={t('inventory.form.namePlaceholder')}
                    maxLength={160}
                    value={form.name}
                    onChangeText={(value) => set('name', value)}
                    error={nameError}
                  />
                  <TextField
                    label={t('inventory.form.brand')}
                    maxLength={80}
                    value={form.brand}
                    onChangeText={(value) => set('brand', value)}
                  />
                  <TextField
                    label={t('inventory.form.model')}
                    maxLength={80}
                    value={form.model}
                    onChangeText={(value) => set('model', value)}
                  />
                  <TextField
                    label={t('inventory.form.color')}
                    maxLength={60}
                    value={form.color}
                    onChangeText={(value) => set('color', value)}
                  />
                  <View>
                    <TextField
                      label={t('inventory.form.size')}
                      maxLength={40}
                      value={form.size}
                      onChangeText={(value) => set('size', value)}
                    />
                    <AppText variant="small" style={styles.hint}>
                      {t('inventory.form.sizeHint')}
                    </AppText>
                  </View>
                  <TextField
                    label={t('inventory.form.material')}
                    maxLength={60}
                    value={form.material}
                    onChangeText={(value) => set('material', value)}
                  />
                  <TextField
                    label={t('inventory.form.shape')}
                    maxLength={60}
                    value={form.shape}
                    onChangeText={(value) => set('shape', value)}
                  />
                  <Select
                    label={t('inventory.form.gender')}
                    value={form.gender}
                    options={[
                      { value: '', label: t('inventory.form.noGender') },
                      ...PRODUCT_GENDERS.map((gender) => ({
                        value: gender,
                        label: t(`portal.genders.${gender}`),
                      })),
                    ]}
                    onChange={(gender) => set('gender', gender)}
                  />
                  <TextField
                    label={t('inventory.form.description')}
                    multiline
                    maxLength={2000}
                    value={form.description}
                    onChangeText={(value) => set('description', value)}
                  />
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('inventory.form.sections.price')}</AppText>
                  <TextField
                    label={t('inventory.form.price')}
                    keyboardType="decimal-pad"
                    maxLength={12}
                    value={form.price}
                    onChangeText={(value) => set('price', value)}
                    error={has('price') ? t('inventory.form.errors.price') : undefined}
                  />
                  {canEditCost ? (
                    <View>
                      <TextField
                        label={t('inventory.form.cost')}
                        keyboardType="decimal-pad"
                        maxLength={12}
                        value={form.cost}
                        onChangeText={(value) => set('cost', value)}
                        error={has('cost') ? t('inventory.form.errors.cost') : undefined}
                      />
                      {!has('cost') ? (
                        <AppText variant="small" style={styles.hint}>
                          {t('inventory.form.costHint')}
                        </AppText>
                      ) : null}
                    </View>
                  ) : null}
                  <TextField
                    label={t('inventory.form.sku')}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={60}
                    value={form.sku}
                    onChangeText={(value) => set('sku', value)}
                    error={skuTaken ? t('inventory.form.errors.SKU_TAKEN') : undefined}
                  />
                  <TextField
                    label={t('inventory.form.barcode')}
                    keyboardType="number-pad"
                    autoCorrect={false}
                    maxLength={60}
                    value={form.barcode}
                    onChangeText={(value) => set('barcode', value)}
                  />
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('inventory.form.sections.stock')}</AppText>
                  {isNew ? (
                    <>
                      <Checkbox
                        label={t('inventory.form.tracksStock')}
                        hint={t('inventory.form.tracksStockHint')}
                        checked={form.tracksStock}
                        onChange={(value) => set('tracksStock', value)}
                      />
                      {form.tracksStock ? (
                        <>
                          <AppText weight="semibold">{t('inventory.form.initialStock')}</AppText>
                          {activeBranches.length > 1 ? (
                            <Select
                              label={t('inventory.form.initialBranch')}
                              value={form.initialBranchId}
                              options={activeBranches.map((branch) => ({
                                value: branch.id,
                                label: branch.name,
                              }))}
                              onChange={(value) => set('initialBranchId', value)}
                            />
                          ) : null}
                          <TextField
                            label={t('inventory.form.initialQuantity')}
                            keyboardType="number-pad"
                            maxLength={6}
                            value={form.initialQuantity}
                            onChangeText={(value) => set('initialQuantity', value)}
                            error={
                              has('initialQuantity')
                                ? t('inventory.form.errors.initialQuantity')
                                : undefined
                            }
                          />
                          <TextField
                            label={t('inventory.form.initialMinimum')}
                            keyboardType="number-pad"
                            maxLength={6}
                            value={form.initialMinimum}
                            onChangeText={(value) => set('initialMinimum', value)}
                            error={
                              has('initialMinimum')
                                ? t('inventory.form.errors.initialMinimum')
                                : undefined
                            }
                          />
                        </>
                      ) : null}
                    </>
                  ) : !form.tracksStock ? (
                    <AppText style={styles.muted}>{t('inventory.noStockTracking')}</AppText>
                  ) : (
                    <>
                      <AppText variant="small" style={styles.muted}>
                        {t('inventory.byBranch.title')}
                      </AppText>
                      {visibleBranches.map((item, index) => (
                        <View
                          key={item.branchId}
                          style={[styles.branch, index > 0 && styles.divider]}
                        >
                          <View style={styles.branchTitle}>
                            <AppText weight="semibold" style={styles.branchName}>
                              {item.branchName}
                            </AppText>
                            {!item.active ? (
                              <Badge
                                tone="neutral"
                                label={t('inventory.byBranch.inactiveBranch')}
                              />
                            ) : null}
                            {item.minQuantity > 0 && item.available <= item.minQuantity ? (
                              <Badge tone="warning" label={t('inventory.stock.low')} />
                            ) : null}
                          </View>
                          <View style={styles.figures}>
                            <Figure label={t('inventory.stock.physical')} value={item.quantity} />
                            <Figure label={t('inventory.stock.reserved')} value={item.reserved} />
                            <Figure label={t('inventory.stock.available')} value={item.available} />
                            <Figure label={t('inventory.stock.minimum')} value={item.minQuantity} />
                          </View>
                          {canMoveStock ? (
                            <View style={styles.actions}>
                              <Button
                                size="sm"
                                variant="secondary"
                                label={t('inventory.actions.in')}
                                onPress={() => openDialog('in', item.branchId)}
                              />
                              <Button
                                size="sm"
                                variant="secondary"
                                label={t('inventory.actions.out')}
                                onPress={() => openDialog('out', item.branchId)}
                              />
                              <Button
                                size="sm"
                                variant="secondary"
                                label={t('inventory.actions.count')}
                                onPress={() => openDialog('count', item.branchId)}
                              />
                            </View>
                          ) : null}
                        </View>
                      ))}
                      {canMoveStock && activeBranches.length > 1 && user?.branchId == null ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="arrows-right-left"
                          label={t('inventory.actions.transfer')}
                          onPress={() => openDialog('transfer', null)}
                        />
                      ) : null}
                    </>
                  )}
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('inventory.form.sections.portal')}</AppText>
                  <Checkbox
                    label={t('inventory.form.published')}
                    hint={t('inventory.form.publishedHint')}
                    checked={form.published}
                    onChange={(value) => set('published', value)}
                  />
                  <Checkbox
                    label={t('inventory.form.active')}
                    hint={t('inventory.form.activeHint')}
                    checked={form.active}
                    onChange={(value) => set('active', value)}
                  />
                  {form.published && !opticaPublished ? (
                    <View style={styles.warning} accessibilityRole="alert">
                      <Icon name="exclamation-triangle" size={20} color={colors.warningText} />
                      <View style={styles.warningBody}>
                        <AppText style={styles.warningText}>
                          {t('inventory.form.opticaHidden')}
                        </AppText>
                        <Button
                          size="sm"
                          variant="secondary"
                          label={t('inventory.form.opticaHiddenLink')}
                          onPress={() => navigation.navigate('OpticaProfile')}
                        />
                      </View>
                    </View>
                  ) : null}
                </Card>

                <Card style={styles.section}>
                  <AppText variant="h3">{t('inventory.form.sections.photos')}</AppText>
                  <AppText variant="small" style={styles.hint}>
                    {t('inventory.form.photosTip')}
                  </AppText>
                  <ProductPhotos
                    images={images}
                    productName={form.name}
                    editable={canEdit}
                    onChange={setImages}
                  />
                </Card>

                {TRY_ON_KINDS.includes(form.kind) ? (
                  <Card style={styles.section}>
                    <TryOnPhotos
                      productName={form.name}
                      size={form.size}
                      editable={canEdit}
                      front={tryOnFront}
                      side={tryOnSide}
                      frameWidth={frameWidth}
                      onFront={setTryOnFront}
                      onSide={setTryOnSide}
                      onFrameWidth={setFrameWidth}
                    />
                  </Card>
                ) : null}

                <ErrorNote message={formError} />
                {canEdit ? (
                  <View style={styles.footer}>
                    <Button
                      variant="dark"
                      label={t(
                        saving
                          ? 'inventory.form.saving'
                          : isNew
                          ? 'inventory.form.create'
                          : 'inventory.form.save'
                      )}
                      disabled={saving}
                      onPress={save}
                    />
                    <Button
                      variant="ghost"
                      label={t('common.cancel')}
                      onPress={() => navigation.goBack()}
                    />
                  </View>
                ) : null}

                {!isNew ? (
                  <View style={styles.recent}>
                    <View style={styles.recentHeader}>
                      <AppText variant="h3">{t('inventory.recent.title')}</AppText>
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('inventory.recent.all')}
                        onPress={() => navigation.navigate('InventoryMovements', { productId })}
                      />
                    </View>
                    {movements.length === 0 ? (
                      <AppText style={styles.muted}>{t('inventory.recent.empty')}</AppText>
                    ) : (
                      <Card flush>
                        {movements.map((movement, index) => (
                          <View key={movement.id} style={index > 0 && styles.divider}>
                            <ProductMovementRow
                              movement={movement}
                              timezone={timezones.get(movement.branchId) ?? 'America/Mexico_City'}
                            />
                          </View>
                        ))}
                      </Card>
                    )}
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        {product ? (
          <ProductStockDialog
            mode={dialogMode}
            productId={product.id}
            productName={product.name}
            branches={activeBranches}
            branchId={dialogBranchId}
            lockedBranch
            stocks={product.branches}
            onSaved={onStockSaved}
            onClose={() => setDialogMode(null)}
          />
        ) : null}
      </SafeAreaView>
    </Screen>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <View>
      <AppText variant="small" style={styles.muted}>
        {label}
      </AppText>
      <AppText weight="semibold" style={styles.figure}>
        {value}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 16 },
    skeleton: { height: 320, borderRadius: radius.lg },
    section: { gap: 16 },
    muted: { color: colors.muted },
    hint: { marginTop: 6, color: colors.muted },
    note: { backgroundColor: colors.infoSoft, borderColor: colors.infoSoft },
    noteText: { color: colors.infoText },
    branch: { gap: 10 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    branchTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    branchName: { flexShrink: 1 },
    figures: { flexDirection: 'row', gap: 20 },
    figure: { fontVariant: ['tabular-nums'] },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    warning: {
      flexDirection: 'row',
      gap: 10,
      borderRadius: radius.md,
      backgroundColor: colors.warningSoft,
      padding: 12,
    },
    warningBody: { flex: 1, gap: 10 },
    warningText: { color: colors.warningText },
    footer: { gap: 8 },
    recent: { gap: 12 },
    recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  })
);
