const normalize = (value: string | null) => {
  const digits = (value ?? "")
    .replace(/\D/g, "")
    .replace(/^(?:00)?509(\d{8})$/, "$1");
  return digits.length >= 8 ? digits : "";
};
export const mail = (value: string | null) =>
  (value ?? "").trim().toLowerCase();

export function identityKeys(
  name: string,
  phone?: string | null,
  email?: string | null,
) {
  const fullName = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
  const number = normalize(phone ?? null);
  const address = mail(email ?? null);
  return [
    fullName && "nom:" + fullName,
    number && "téléphone:" + number,
    address && "e-mail:" + address,
  ].filter(Boolean);
}

type Card = {
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
};
export function cardKeys(cards: Card[]) {
  return new Set(
    cards.flatMap((c) =>
      identityKeys(c.first_name + " " + c.last_name, c.phone, c.email),
    ),
  );
}
