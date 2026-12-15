import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard.tsx';
import { useApp } from '../context/AppContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import type { Product } from '../shared/types.ts';

export function MenuPage() {
  const { categories } = useApp();
  const { search } = useRouter();

  const initialCat = new URLSearchParams(search).get('category') || 'all';

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [foodType, setFoodType] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState('featured');

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramCat = new URLSearchParams(search).get('category');
    if (paramCat) setSelectedCategory(paramCat);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        if (selectedCategory !== 'all') params.set('category', selectedCategory);
        if (foodType !== 'all') params.set('foodType', foodType);
        if (availableOnly) params.set('availableOnly', 'true');
        params.set('sort', sort);

        const res = await fetch(`/api/menu?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Unable to load menu items.');
        const data = await res.json();
        setProducts(data.products ?? []);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to fetch menu.');
      } finally {
        setLoading(false);
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedCategory, foodType, availableOnly, sort]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setFoodType('all');
    setAvailableOnly(false);
    setSort('featured');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1817]">
          Kitchen Menu
        </h1>
        <p className="text-sm text-[#524B44]">
          All dishes, prices, portions, and availability are synced live from our kitchen catalog.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-4 pb-6 border-b border-[#E5E0D8]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <label htmlFor="menu-search" className="sr-only">
              Search dishes
            </label>
            <Search
              className="w-4 h-4 text-[#6B645D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search burgers, biryani, rolls, noodles..."
              className="w-full pl-10 pr-9 py-2.5 min-h-[44px] text-sm bg-white border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B645D] hover:text-[#1A1817]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="menu-dietary" className="sr-only">
              Filter by dietary preference
            </label>
            <select
              id="menu-dietary"
              value={foodType}
              onChange={(e) => setFoodType(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
            >
              <option value="all">All Dietary Types</option>
              <option value="veg">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="non_veg">Non-Veg</option>
              <option value="egg">Egg</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="menu-sort" className="sr-only">
              Sort menu items
            </label>
            <select
              id="menu-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
            >
              <option value="featured">Featured</option>
              <option value="popular">Bestsellers</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest</option>
            </select>
          </div>

          <label className="md:col-span-2 flex items-center gap-2 px-3 py-2.5 min-h-[44px] text-sm text-[#1A1817] bg-white border border-[#D8D2C8] rounded-lg cursor-pointer select-none">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="accent-[#C2410C]"
            />
            <span className="whitespace-nowrap">In Stock Only</span>
          </label>
        </div>

        {/* Interactive Category Tabs */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#1A1817] text-white'
                : 'bg-[#F2EFE9] text-[#524B44] hover:text-[#1A1817]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.slug}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat.slug
                  ? 'bg-[#1A1817] text-white'
                  : 'bg-[#F2EFE9] text-[#524B44] hover:text-[#1A1817]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-96 rounded-xl bg-[#EFECE5] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="p-8 border border-[#FECACA] bg-[#FEF2F2] rounded-xl text-center space-y-3">
          <p className="text-sm text-[#991B1B]">{error}</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 bg-[#1A1817] text-white text-xs font-semibold rounded-lg"
          >
            Retry
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="p-12 border border-[#E5E0D8] bg-white rounded-xl text-center space-y-4">
          <SlidersHorizontal className="w-8 h-8 mx-auto text-[#857D74]" strokeWidth={1.5} />
          <div className="space-y-1">
            <p className="text-base font-semibold text-[#1A1817]">No dishes match your filters</p>
            <p className="text-sm text-[#524B44]">
              Try adjusting your search query or clearing your active filters.
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="px-5 py-2.5 bg-[#1A1817] text-white text-sm font-medium rounded-lg"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-[#6B645D] tabular-nums">
            Showing {products.length} dish{products.length === 1 ? '' : 'es'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
