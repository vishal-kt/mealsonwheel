import { useCallback, useEffect, useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatPaise } from '../../shared/pricing.ts';
import type { Category, FoodType, Product } from '../../shared/types.ts';

interface EditableVariant {
  name: string;
  priceDeltaInr: string;
}

interface EditableOption {
  name: string;
  priceDeltaInr: string;
}

interface EditableGroup {
  name: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: EditableOption[];
}

export function AdminCatalog() {
  const { apiFetch, notify, refreshBootstrap } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  // Category Form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Product Form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>(0);
  const [description, setDescription] = useState('');
  const [basePriceInr, setBasePriceInr] = useState('299');
  const [salePriceInr, setSalePriceInr] = useState('');
  const [foodType, setFoodType] = useState<FoodType>('veg');
  const [prepMinutes, setPrepMinutes] = useState('20');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [variants, setVariants] = useState<EditableVariant[]>([]);
  const [groups, setGroups] = useState<EditableGroup[]>([]);
  const [saving, setSaving] = useState(false);

  const loadCatalog = useCallback(async () => {
    const [cRes, pRes] = await Promise.all([
      apiFetch('/api/admin/categories'),
      apiFetch(`/api/admin/products?includeArchived=${showArchived}`),
    ]);
    if (cRes.ok) {
      const cData = await cRes.json();
      setCategories(cData.categories ?? []);
      if (categoryId === 0 && cData.categories?.[0]) {
        setCategoryId(cData.categories[0].id);
      }
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      setProducts(pData.products ?? []);
    }
  }, [apiFetch, showArchived, categoryId]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const resetProductForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setBasePriceInr('299');
    setSalePriceInr('');
    setFoodType('veg');
    setPrepMinutes('20');
    setImageUrl('');
    setIsAvailable(true);
    setIsFeatured(false);
    setVariants([]);
    setGroups([]);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setCategoryId(p.categoryId);
    setDescription(p.description);
    setBasePriceInr((p.basePricePaise / 100).toString());
    setSalePriceInr(p.salePricePaise !== null ? (p.salePricePaise / 100).toString() : '');
    setFoodType(p.foodType);
    setPrepMinutes(p.preparationMinutes ? String(p.preparationMinutes) : '');
    setImageUrl(p.imageUrl);
    setIsAvailable(p.isAvailable);
    setIsFeatured(p.isFeatured);
    setVariants(
      p.variants.map((v) => ({
        name: v.name,
        priceDeltaInr: (v.priceDeltaPaise / 100).toString(),
      })),
    );
    setGroups(
      p.customizationGroups.map((g) => ({
        name: g.name,
        isRequired: g.isRequired,
        minSelections: g.minSelections,
        maxSelections: g.maxSelections,
        options: g.options.map((o) => ({
          name: o.name,
          priceDeltaInr: (o.priceDeltaPaise / 100).toString(),
        })),
      })),
    );
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('Image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      const res = await apiFetch('/api/admin/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Upload failed.', 'error');
        return;
      }
      setImageUrl(data.url);
      notify('Dish image uploaded.', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        categoryId,
        name,
        description,
        basePricePaise: Math.round(Number(basePriceInr) * 100),
        salePricePaise: salePriceInr.trim() ? Math.round(Number(salePriceInr) * 100) : null,
        foodType,
        preparationMinutes: prepMinutes ? Number(prepMinutes) : null,
        imageUrl,
        imageAlt: name,
        isAvailable,
        isFeatured,
        variants: variants
          .filter((v) => v.name.trim())
          .map((v) => ({
            name: v.name.trim(),
            priceDeltaPaise: Math.round((Number(v.priceDeltaInr) || 0) * 100),
          })),
        customizationGroups: groups
          .filter((g) => g.name.trim())
          .map((g) => ({
            name: g.name.trim(),
            isRequired: g.isRequired,
            minSelections: g.minSelections,
            maxSelections: g.maxSelections,
            options: g.options
              .filter((o) => o.name.trim())
              .map((o) => ({
                name: o.name.trim(),
                priceDeltaPaise: Math.round((Number(o.priceDeltaInr) || 0) * 100),
              })),
          })),
      };

      const url = editingId ? `/api/admin/products/${editingId}` : '/api/admin/products';
      const method = editingId ? 'PUT' : 'POST';
      const res = await apiFetch(url, { method, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not save dish.', 'error');
        return;
      }
      notify(editingId ? 'Dish updated in live catalog.' : 'Dish added to live catalog.', 'success');
      resetProductForm();
      await loadCatalog();
      await refreshBootstrap();
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: catName, description: catDesc, isActive: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Unable to create category.', 'error');
      return;
    }
    setCatName('');
    setCatDesc('');
    notify('Category created.', 'success');
    await loadCatalog();
    await refreshBootstrap();
  };

  const toggleProductField = async (
    id: number,
    field: 'isAvailable' | 'isFeatured' | 'archived',
    value: boolean,
  ) => {
    const res = await apiFetch(`/api/admin/products/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ field, value }),
    });
    if (res.ok) {
      await loadCatalog();
      await refreshBootstrap();
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Menu & Catalog</h2>
        <p className="text-xs text-[#6B645D]">
          Changes immediately update the live storefront menu, pricing validation, and checkout.
        </p>
      </div>

      {/* Category Creation Bar */}
      <form
        onSubmit={handleCreateCategory}
        className="bg-white border border-[#E5E0D8] rounded-lg p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label htmlFor="cat-name" className="block text-xs font-medium text-[#524B44] mb-1">
            New Category Name
          </label>
          <input
            id="cat-name"
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="E.g. Starters & Small Plates"
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div className="md:col-span-6">
          <label htmlFor="cat-desc" className="block text-xs font-medium text-[#524B44] mb-1">
            Description
          </label>
          <input
            id="cat-desc"
            type="text"
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="Short subtitle shown on storefront"
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full py-2 px-3 bg-[#1A1817] hover:bg-[#322E2B] text-white text-xs font-semibold rounded-md"
          >
            Add Category
          </button>
        </div>
      </form>

      {/* Product Editor Form */}
      <form
        onSubmit={handleSaveProduct}
        className="bg-white border border-[#E5E0D8] rounded-lg p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1A1817]">
            {editingId ? `Editing Dish #${editingId}` : 'Add New Dish'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetProductForm}
              className="text-xs text-[#C2410C] underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="prod-name" className="block text-xs font-medium text-[#524B44] mb-1">
              Dish Name *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="prod-cat" className="block text-xs font-medium text-[#524B44] mb-1">
              Category *
            </label>
            <select
              id="prod-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="prod-type" className="block text-xs font-medium text-[#524B44] mb-1">
              Food Type
            </label>
            <select
              id="prod-type"
              value={foodType}
              onChange={(e) => setFoodType(e.target.value as FoodType)}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            >
              <option value="veg">Veg</option>
              <option value="vegan">Vegan</option>
              <option value="non_veg">Non-Veg</option>
              <option value="egg">Egg</option>
              <option value="unspecified">Unspecified</option>
            </select>
          </div>
          <div>
            <label htmlFor="prod-base" className="block text-xs font-medium text-[#524B44] mb-1">
              Base Price (INR) *
            </label>
            <input
              id="prod-base"
              type="number"
              step="1"
              min="0"
              required
              value={basePriceInr}
              onChange={(e) => setBasePriceInr(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="prod-sale" className="block text-xs font-medium text-[#524B44] mb-1">
              Sale Price (INR, optional)
            </label>
            <input
              id="prod-sale"
              type="number"
              step="1"
              min="0"
              value={salePriceInr}
              onChange={(e) => setSalePriceInr(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="prod-prep" className="block text-xs font-medium text-[#524B44] mb-1">
              Prep Minutes
            </label>
            <input
              id="prod-prep"
              type="number"
              min="1"
              value={prepMinutes}
              onChange={(e) => setPrepMinutes(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="prod-img" className="block text-xs font-medium text-[#524B44] mb-1">
              Image URL or Upload
            </label>
            <div className="flex gap-1.5">
              <input
                id="prod-img"
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/uploads/..."
                className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-[#D8D2C8] rounded-md"
              />
              <label className="px-2.5 py-2 bg-[#F2EFE9] hover:bg-[#E5E0D8] rounded-md cursor-pointer inline-flex items-center">
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageFile}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="prod-desc" className="block text-xs font-medium text-[#524B44] mb-1">
            Description
          </label>
          <textarea
            id="prod-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
        </div>

        {/* Variants Editor */}
        <div className="space-y-2 pt-3 border-t border-[#E5E0D8]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#1A1817]">Portion / Size Variants</span>
            <button
              type="button"
              onClick={() => setVariants((prev) => [...prev, { name: '', priceDeltaInr: '0' }])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Variant
            </button>
          </div>
          {variants.map((v, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input
                type="text"
                placeholder="Variant name (e.g. Large)"
                value={v.name}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                  )
                }
                className="flex-1 px-2.5 py-1.5 text-xs border border-[#D8D2C8] rounded-md"
              />
              <input
                type="number"
                placeholder="+INR"
                value={v.priceDeltaInr}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, priceDeltaInr: e.target.value } : item,
                    ),
                  )
                }
                className="w-24 px-2.5 py-1.5 text-xs font-mono border border-[#D8D2C8] rounded-md"
              />
              <button
                type="button"
                onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                className="text-xs text-[#B91C1C]"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        {/* Customization Groups Editor */}
        <div className="space-y-3 pt-3 border-t border-[#E5E0D8]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#1A1817]">Customization Groups</span>
            <button
              type="button"
              onClick={() =>
                setGroups((prev) => [
                  ...prev,
                  {
                    name: '',
                    isRequired: false,
                    minSelections: 0,
                    maxSelections: 2,
                    options: [{ name: '', priceDeltaInr: '0' }],
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Group
            </button>
          </div>
          {groups.map((g, gIdx) => (
            <div key={gIdx} className="p-3 bg-[#FAF9F6] border border-[#E5E0D8] rounded-md space-y-2">
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  placeholder="Group name (e.g. Spice Level)"
                  value={g.name}
                  onChange={(e) =>
                    setGroups((prev) =>
                      prev.map((item, i) => (i === gIdx ? { ...item, name: e.target.value } : item)),
                    )
                  }
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-[#D8D2C8] rounded-md"
                />
                <label className="text-xs flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={g.isRequired}
                    onChange={(e) =>
                      setGroups((prev) =>
                        prev.map((item, i) =>
                          i === gIdx
                            ? {
                                ...item,
                                isRequired: e.target.checked,
                                minSelections: e.target.checked ? Math.max(1, item.minSelections) : 0,
                              }
                            : item,
                        ),
                      )
                    }
                  />
                  Required
                </label>
                <label className="text-xs flex items-center gap-1">
                  Max
                  <input
                    type="number"
                    min="1"
                    value={g.maxSelections}
                    onChange={(e) =>
                      setGroups((prev) =>
                        prev.map((item, i) =>
                          i === gIdx ? { ...item, maxSelections: Number(e.target.value) || 1 } : item,
                        ),
                      )
                    }
                    className="w-14 px-2 py-1 text-xs bg-white border border-[#D8D2C8] rounded"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setGroups((prev) => prev.filter((_, i) => i !== gIdx))}
                  className="text-xs text-[#B91C1C]"
                >
                  Remove Group
                </button>
              </div>
              <div className="pl-3 space-y-1.5">
                {g.options.map((opt, oIdx) => (
                  <div key={oIdx} className="flex gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Option name"
                      value={opt.name}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((grp, i) =>
                            i === gIdx
                              ? {
                                  ...grp,
                                  options: grp.options.map((o, j) =>
                                    j === oIdx ? { ...o, name: e.target.value } : o,
                                  ),
                                }
                              : grp,
                          ),
                        )
                      }
                      className="flex-1 px-2.5 py-1 text-xs bg-white border border-[#D8D2C8] rounded"
                    />
                    <input
                      type="number"
                      placeholder="+INR"
                      value={opt.priceDeltaInr}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((grp, i) =>
                            i === gIdx
                              ? {
                                  ...grp,
                                  options: grp.options.map((o, j) =>
                                    j === oIdx ? { ...o, priceDeltaInr: e.target.value } : o,
                                  ),
                                }
                              : grp,
                          ),
                        )
                      }
                      className="w-20 px-2 py-1 text-xs font-mono bg-white border border-[#D8D2C8] rounded"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setGroups((prev) =>
                      prev.map((grp, i) =>
                        i === gIdx
                          ? { ...grp, options: [...grp.options, { name: '', priceDeltaInr: '0' }] }
                          : grp,
                      ),
                    )
                  }
                  className="text-[11px] font-semibold text-[#C2410C]"
                >
                  + Add Option
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#E5E0D8]">
          <div className="flex items-center gap-5 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="accent-[#C2410C]"
              />
              Available for ordering
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="accent-[#C2410C]"
              />
              Featured on Homepage
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold rounded-lg"
          >
            {saving ? 'Saving...' : editingId ? 'Save Dish Changes' : 'Create Dish'}
          </button>
        </div>
      </form>

      {/* Product Table */}
      <div className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E0D8] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1A1817]">Catalog Items ({products.length})</h3>
          <label className="text-xs text-[#524B44] flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Dish</th>
                <th className="py-2.5 px-4 font-medium">Category</th>
                <th className="py-2.5 px-4 font-medium text-right">Price</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4]">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-medium text-[#1A1817]">
                    {p.name}
                    {p.isSampleData && (
                      <span className="ml-2 text-[11px] text-[#857D74]">(Sample)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#524B44]">{p.categoryName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatPaise(p.salePricePaise ?? p.basePricePaise)}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleProductField(p.id, 'isAvailable', !p.isAvailable)}
                      className={`font-semibold underline ${
                        p.isAvailable ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {p.isAvailable ? 'Available' : 'Sold Out'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => startEditProduct(p)}
                      className="font-semibold text-[#1A1817] hover:text-[#C2410C]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleProductField(p.id, 'isFeatured', !p.isFeatured)}
                      className="text-[#524B44] hover:text-[#1A1817]"
                    >
                      {p.isFeatured ? 'Unfeature' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleProductField(p.id, 'archived', !p.archivedAt)}
                      className="text-[#B91C1C]"
                    >
                      {p.archivedAt ? 'Restore' : 'Archive'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
