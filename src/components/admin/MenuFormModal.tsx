'use client';

import { useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import {
  createPizza,
  resolveImageUrl,
  updatePizza,
  uploadPizzaImage,
} from '@/lib/api';
import type { MenuCategory, Pizza } from '@/types/pizza';

interface MenuFormModalProps {
  initialPizza?: Pizza | null;
  onClose: () => void;
  onSaved: () => void;
}

export function MenuFormModal({
  initialPizza,
  onClose,
  onSaved,
}: MenuFormModalProps) {
  const [name, setName] = useState(initialPizza?.name ?? '');
  const [description, setDescription] = useState(
    initialPizza?.description ?? '',
  );
  const [price, setPrice] = useState(String(initialPizza?.price ?? 180));
  const [category, setCategory] = useState<MenuCategory>(
    initialPizza?.category ?? 'PIZZA',
  );
  const [imageUrl, setImageUrl] = useState<string | null>(
    initialPizza?.imageUrl ?? null,
  );
  const [isAvailable, setIsAvailable] = useState(
    initialPizza?.isAvailable ?? true,
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = resolveImageUrl(imageUrl);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      const res = await uploadPizzaImage(file);
      setImageUrl(res.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        price: Number(price) || 180,
        category,
        imageUrl,
        isAvailable,
      };
      if (initialPizza) {
        await updatePizza(initialPizza.id, payload);
      } else {
        await createPizza(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกเมนูไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="text-lg font-bold text-stone-900">
            {initialPizza ? 'แก้ไขเมนูอาหาร' : 'เพิ่มเมนูใหม่'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Upload image */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-stone-800">
              รูปภาพสินค้า (JPG, PNG, WEBP ไม่เกิน 5MB)
            </label>
            <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50">
              {previewUrl ? (
                <div className="relative h-44 w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="ตัวอย่างรูปเมนู"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl(null)}
                    className="absolute right-2 top-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white hover:bg-black/80 cursor-pointer"
                  >
                    ลบรูป
                  </button>
                </div>
              ) : (
                <label className="flex h-36 cursor-pointer flex-col items-center justify-center gap-2 text-stone-500 hover:text-orange-600">
                  {uploading ? (
                    <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
                  ) : (
                    <ImagePlus className="h-8 w-8" />
                  )}
                  <span className="text-xs font-medium">
                    {uploading
                      ? 'กำลังอัปโหลดรูป...'
                      : 'คลิกเพื่อเลือกรูปจากมือถือหรือคอม'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-stone-800">
              ชื่อเมนู <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น ฮาวายเอี้ยน, ซีฟู้ดเดอลุกซ์"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-stone-800">
              รายละเอียดส่วนผสม
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น แฮม สับปะรด ซอสพิซซ่าสูตรพิเศษ ชีสแน่นๆ"
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                ราคา (บาท)
              </label>
              <input
                type="number"
                required
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-stone-800">
                หมวดหมู่
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MenuCategory)}
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
              >
                <option value="PIZZA">พิซซ่า</option>
                <option value="SIDE">ของทานเล่น</option>
                <option value="DRINK">เครื่องดื่ม</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-4 w-4 accent-orange-600"
            />
            เปิดขายทันที
          </label>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-stone-200 py-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex-1 rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-orange-700 disabled:bg-stone-300 cursor-pointer"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกเมนู'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
