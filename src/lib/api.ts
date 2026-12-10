import type {
  AdminOrdersResponse,
  CrustType,
  CustomerAuthResponse,
  DeliveryType,
  MenuCategory,
  Order,
  OrderStatus,
  Pizza,
  ShopSetting,
} from '@/types/pizza';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const ASSET_ORIGIN = API_URL.replace(/\/api\/?$/, '');

export function resolveImageUrl(imageUrl: string | null | undefined): string | null {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  if (imageUrl.startsWith('/pizzas/')) {
    return imageUrl;
  }
  return `${ASSET_ORIGIN}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    let message = 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์';
    try {
      const data = (await res.json()) as {
        message?: string | string[];
        errors?: string[];
      };
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        message = data.errors[0];
      } else if (Array.isArray(data.message)) {
        message = data.message[0];
      } else if (typeof data.message === 'string') {
        message = data.message;
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

// Customer Auth APIs
export const fetchCustomerMe = () =>
  apiRequest<CustomerAuthResponse>('/auth/me');

export const customerLogin = (payload: { email: string; password: string }) =>
  apiRequest<CustomerAuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const customerRegister = (payload: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) =>
  apiRequest<CustomerAuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const customerLogout = () =>
  apiRequest<CustomerAuthResponse>('/auth/logout', {
    method: 'POST',
  });

// Customer APIs
export const fetchPizzas = () => apiRequest<Pizza[]>('/pizzas');
export const fetchShopStatus = () => apiRequest<ShopSetting>('/shop/status');
export const fetchOrderByCode = (orderCode: string) =>
  apiRequest<Order>(`/orders/${encodeURIComponent(orderCode)}`);
export const fetchMyOrders = () => apiRequest<Order[]>('/orders/my');

export const createOrder = (payload: {
  customerName: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryAddress?: string | null;
  note?: string | null;
  items: Array<{
    pizzaId: number;
    crustType: CrustType;
    extraCheese: boolean;
    quantity: number;
    itemNote?: string | null;
  }>;
}) =>
  apiRequest<Order>('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

// Admin Auth APIs
export const checkAdminMe = () =>
  apiRequest<{
    authenticated: boolean;
    admin?: { id: string; username: string | null; name: string } | null;
  }>('/admin/me');

export const adminLogin = (username: string, password: string) =>
  apiRequest<{
    authenticated: boolean;
    admin?: { id: string; username: string | null; name: string } | null;
  }>('/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });

export const adminLogout = () =>
  apiRequest<{ authenticated: boolean }>('/admin/logout', {
    method: 'POST',
  });

// Admin Menu & Upload APIs
export const uploadPizzaImage = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiRequest<{ imageUrl: string }>('/admin/upload', {
    method: 'POST',
    body: formData,
  });
};

export const createPizza = (payload: {
  name: string;
  description?: string | null;
  price?: number;
  imageUrl?: string | null;
  category?: MenuCategory;
  isAvailable?: boolean;
}) =>
  apiRequest<Pizza>('/admin/pizzas', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updatePizza = (
  id: number,
  payload: Partial<{
    name: string;
    description: string | null;
    price: number;
    imageUrl: string | null;
    category: MenuCategory;
    isAvailable: boolean;
  }>,
) =>
  apiRequest<Pizza>(`/admin/pizzas/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const togglePizzaAvailability = (id: number, isAvailable: boolean) =>
  apiRequest<Pizza>(`/admin/pizzas/${id}/availability`, {
    method: 'PATCH',
    body: JSON.stringify({ isAvailable }),
  });

export const deletePizza = (id: number) =>
  apiRequest<{ deleted: true; id: number }>(`/admin/pizzas/${id}`, {
    method: 'DELETE',
  });

// Admin Orders & Shop APIs
export const fetchAdminOrders = (status?: OrderStatus) =>
  apiRequest<AdminOrdersResponse>(
    `/admin/orders${status ? `?status=${status}` : ''}`,
  );

export const updateOrderStatus = (id: string, status: OrderStatus) =>
  apiRequest<Order>(`/admin/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });

export const updateShopStatus = (
  isShopOpen: boolean,
  closedMessage?: string | null,
) =>
  apiRequest<ShopSetting>('/admin/shop/status', {
    method: 'PATCH',
    body: JSON.stringify({ isShopOpen, closedMessage }),
  });
