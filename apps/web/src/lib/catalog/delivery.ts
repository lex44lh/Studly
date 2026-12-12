export const deliveryLabels = { online: "Онлайн", in_person: "При личной встрече" } as const;
export type DeliveryMethod = keyof typeof deliveryLabels;

export function isDeliveryMethod(value: unknown): value is DeliveryMethod {
  return value === "online" || value === "in_person";
}
