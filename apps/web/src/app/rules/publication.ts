const documentTitles = {
  "user-agreement": "Пользовательское соглашение",
  offer: "Условия заказа",
  "payment-and-refunds": "Оплата, отмена и возврат",
  privacy: "Политика обработки персональных данных",
  "performer-terms": "Условия для исполнителей",
  "data-consent": "Согласие на обработку персональных данных",
  cookies: "Использование cookies",
} as const;

type DocumentId = keyof typeof documentTitles;

const documentDescriptions: Record<DocumentId, string> = {
  "user-agreement": "Как пользоваться STUDLY и какие обязанности есть у площадки и участников.",
  offer: "Как согласовываются услуга, стоимость, срок и результат заказа.",
  "payment-and-refunds": "Когда доступны платежи и как действовать при отмене или обращении за возвратом.",
  privacy: "Какие персональные данные обрабатывает STUDLY и как обратиться по вопросам их обработки.",
  "performer-terms": "Требования к исполнителям, размещению предложений и модерации.",
  "data-consent": "Обработка добровольно предоставленных сведений профиля.",
  cookies: "Cookies и локальные данные в браузере.",
};

export function getLegalDocumentInfo(slug: string) {
  if (!Object.hasOwn(documentTitles, slug)) return null;
  const id = slug as DocumentId;
  return { title: documentTitles[id], description: documentDescriptions[id] };
}

type LegalDocument = {
  version: string;
  effectiveDate: string;
  sections: readonly { title: string; text: readonly string[] }[];
};

type LegalPublication = {
  operator: {
    name: string;
    inn: string;
    ogrnip: string;
    address: string;
    phone: string;
    email?: string;
  };
  documents: Readonly<Record<DocumentId, LegalDocument>>;
};

// Fill from the approved publication package, including the operator's public details.
export function getApprovedLegalPublication(): LegalPublication | null {
  return null;
}

export function getLegalDocumentIndex() {
  return Object.entries(documentTitles).filter(([id]) => id !== "data-consent");
}

export function getLegalDocument(slug: string) {
  if (!Object.hasOwn(documentTitles, slug)) return null;
  const id = slug as DocumentId;
  const publication = getApprovedLegalPublication();
  return publication ? { title: documentTitles[id], ...publication.documents[id] } : null;
}
