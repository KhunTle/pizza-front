'use client';

import { useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { resolveImageUrl } from '@/lib/api';
import type { CrustType, Pizza } from '@/types/pizza';

interface PizzaOptionModalProps {
  pizza: Pizza;
  extraCheesePrice: number;
  onClose: () => void;
  onAdd: (item: {
    pizza: Pizza;
    crustType: CrustType;
    extraCheese: boolean;
    quantity: number;
    itemNote: string;
  }) => void;
}

export function PizzaOptionModal({
  pizza,
  extraCheesePrice,
  onClose,
  onAdd,
}: PizzaOptionModalProps) {
  const [crustType, setCrustType] = useState<CrustType>('SOFT');
  const [extraCheese, setExtraCheese] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [itemNote, setItemNote] = useState('');

  const imgSrc = resolveImageUrl(pizza.imageUrl);
  const unitPrice = pizza.price + (extraCheese ? extraCheesePrice : 0);
  const total = unitPrice * quantity;

  const handleSubmit = () => {
    onAdd({
      pizza,
      crustType,
      extraCheese,
      quantity,
      itemNote: itemNote.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="relative h-48 w-full bg-gradient-to-br from-orange-100 to-amber-50">
          {imgSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imgSrc}
              alt={pizza.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-6xl">
              🍕
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-700 shadow hover:bg-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-xl font-bold text-stone-900">{pizza.name}</h3>
              <span className="shrink-0 rounded-full bg-orange-50 px-3 py-1 text-base font-bold text-orange-600">
                ฿{pizza.price}
              </span>
            </div>
            {pizza.description && (
              <p className="mt-1 text-sm text-stone-500">{pizza.description}</p>
            )}
            <p className="mt-1 text-xs text-stone-400">ขนาดมาตรฐาน (1 ไซส์)</p>
          </div>

          {/* เลือกแป้ง */}
          <div>
            <p className="mb-2 text-sm font-semibold text-stone-800">
              เลือกแป้ง <span className="text-red-500">*</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'SOFT', label: 'แป้งนุ่ม', sub: 'หนานุ่ม หอมเนย' },
                  { id: 'CRISPY', label: 'แป้งกรอบ', sub: 'บางกรอบ เคี้ยวเพลิน' },
                ] as const
              ).map((opt) => {
                const active = crustType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCrustType(opt.id)}
                    className={`rounded-2xl border-2 p-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-orange-500 bg-orange-50/70'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-900">
                        {opt.label}
                      </span>
                      {active && <Check className="h-4 w-4 text-orange-600" />}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* เพิ่มชีส */}
          <div>
            <p className="mb-2 text-sm font-semibold text-stone-800">
              ตัวเลือกเสริม
            </p>
            <button
              type="button"
              onClick={() => setExtraCheese((prev) => !prev)}
              className={`flex w-full items-center justify-between rounded-2xl border-2 px-4 py-3 transition cursor-pointer ${
                extraCheese
                  ? 'border-amber-500 bg-amber-50'
                  : 'border-stone-200 hover:border-stone-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                    extraCheese
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-stone-300 bg-white'
                  }`}
                >
                  {extraCheese && <Check className="h-3.5 w-3.5" />}
                </div>
                <span className="font-medium text-stone-800">🧀 เพิ่มชีส</span>
              </div>
              <span className="font-semibold text-amber-700">
                +฿{extraCheesePrice}
              </span>
            </button>
          </div>

          {/* หมายเหตุ */}
          <div>
            <label
              htmlFor="item-note"
              className="mb-1.5 block text-sm font-semibold text-stone-800"
            >
              หมายเหตุเพิ่มเติม (ถ้ามี)
            </label>
            <input
              id="item-note"
              type="text"
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              maxLength={200}
              placeholder="เช่น ไม่ใส่หอมใหญ่, ตัด 8 ชิ้น"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          {/* จำนวน + ปุ่มเพิ่ม */}
          <div className="flex items-center gap-3 pt-1">
            <div className="flex items-center rounded-xl border border-stone-200 bg-stone-50 p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-700 hover:bg-white cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-9 text-center font-bold text-stone-900">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-700 hover:bg-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              className="flex-1 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white shadow-md hover:bg-orange-700 active:scale-[0.99] transition cursor-pointer"
            >
              เพิ่มลงตะกร้า • ฿{total}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
