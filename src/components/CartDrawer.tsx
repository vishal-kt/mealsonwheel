import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    cartSubtotalHintPaise,
  } = useApp();
  const { navigate } = useRouter();

  if (!cartDrawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      onClick={() => setCartDrawerOpen(false)}
    >
      <div
        className="w-full max-w-md bg-[#FAF9F6] h-full flex flex-col border-l border-[#E5E0D8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#1A1817]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#1A1817]">Your Bag</h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-[#524B44] hover:bg-[#EFECE5]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <ShoppingBag className="w-10 h-10 text-[#A8A096]" strokeWidth={1.5} />
              <div className="space-y-1">
                <p className="text-base font-medium text-[#1A1817]">Your bag is empty</p>
                <p className="text-sm text-[#6B645D] max-w-xs">
                  Browse the menu to customize dishes and build your order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/menu');
                }}
                className="px-5 py-2.5 bg-[#1A1817] hover:bg-[#322E2B] text-white text-sm font-medium rounded-lg transition-colors"
              >
                Explore Menu
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E0D8]">
              {cart.map((item) => (
                <li key={item.cartKey} className="py-4 first:pt-0 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A1817] leading-snug">
                        {item.productName}
                      </p>
                      {(item.variantName || item.customizationLabels.length > 0) && (
                        <p className="text-xs text-[#6B645D] mt-0.5 leading-relaxed">
                          {[item.variantName, ...item.customizationLabels]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      {item.itemNotes && (
                        <p className="text-xs text-[#6B645D] italic mt-1">
                          Note: {item.itemNotes}
                        </p>
                      )}
                    </div>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#1A1817] shrink-0">
                      {formatPaise(item.unitPricePaiseHint * item.quantity)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#D8D2C8] bg-white rounded-md">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.productName}`}
                        className="w-8 h-8 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono tabular-nums text-xs font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.productName}`}
                        className="w-8 h-8 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.cartKey)}
                      aria-label={`Remove ${item.productName}`}
                      className="inline-flex items-center gap-1 text-xs text-[#6B645D] hover:text-[#B91C1C] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E5E0D8] bg-white space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#524B44]">Estimated Subtotal</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#1A1817]">
                {formatPaise(cartSubtotalHintPaise)}
              </span>
            </div>
            <p className="text-xs text-[#6B645D]">
              Final prices, coupons, delivery fees, and tax are verified on the server at checkout.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/cart');
                }}
                className="py-3 px-4 border border-[#1A1817] text-[#1A1817] hover:bg-[#F2EFE9] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                View Cart
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="py-3 px-4 bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
