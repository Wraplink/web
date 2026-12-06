import {apiClient} from "@/lib/api/client";

export type AdminDiscount = {
    id: string;
    code: string;
    discountType: "percent" | "fixed";
    discountValue: number;
    currency: string | null;
    active: boolean;
    startsAt: string | null;
    expiresAt: string | null;
    maxRedemptions: number | null;
    redemptions: number;
    assignedUserId: string | null;
    assignedUserEmail: string | null;
    emailStatus: "pending" | "sent" | "failed" | null;
    lastEmailAt: string | null;
    emailAttempts: number;
    createdAt: string;
};

export type CreateDiscount = {
    code: string;
    discountType: "percent" | "fixed";
    discountValue: number;
    currency: string | null;
    active: boolean;
    startsAt: string | null;
    expiresAt: string | null;
    maxRedemptions: number | null;
    assignedUserId: string | null;
};

const base = "/api/v1/admin/payment-reviews/discounts";

export async function listAdminDiscounts(): Promise<AdminDiscount[]> {
    const {data} = await apiClient.get<{discounts: AdminDiscount[]}>(base);
    return data.discounts;
}

export async function createAdminDiscount(input: CreateDiscount): Promise<void> {
    await apiClient.post(base, input);
}

export async function disableAdminDiscount(id: string): Promise<void> {
    await apiClient.post(`${base}/${encodeURIComponent(id)}/disable`);
}

export async function sendAdminDiscountEmail(id: string): Promise<void> {
    await apiClient.post(`${base}/${encodeURIComponent(id)}/send-email`);
}

export type DiscountCustomer = {id:string;email:string;name:string;emailVerified:boolean};
export async function searchDiscountCustomers(search:string):Promise<DiscountCustomer[]> {
 const {data}=await apiClient.get<{users:DiscountCustomer[]}>(base+"/customers",{params:{search}});
 return data.users;
}
