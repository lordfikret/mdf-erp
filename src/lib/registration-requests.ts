export type RegistrationInput = {
  name: string;
  email: string;
  department: string;
  job: string;
  note: string;
};
export type RegistrationRequest = RegistrationInput & {
  id: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  decisionNote?: string;
};
export function validateRegistrationInput(value: unknown): RegistrationInput {
  if (!value || typeof value !== "object")
    throw new Error("Talep bilgileri eksik.");
  const input = value as Record<string, unknown>;
  const text = (key: string, max: number) => {
    if (typeof input[key] !== "string" || (input[key] as string).length > max)
      throw new Error("Talep bilgilerini kontrol edin.");
    return (input[key] as string).trim();
  };
  const result = {
    name: text("name", 150),
    email: text("email", 254).toLowerCase(),
    department: text("department", 120),
    job: text("job", 120),
    note: text("note", 1000),
  };
  if (!result.name || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(result.email))
    throw new Error("Ad soyad ve geçerli e-posta adresi gerekli.");
  return result;
}
