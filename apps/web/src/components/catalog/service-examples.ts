import type { HelpType, Subject } from "@/lib/catalog/taxonomy";

export const serviceExamples = [
  {
    id: "math",
    title: "Подготовка к экзамену по математике",
    subject: "Математика",
    format: "Подготовка к экзаменам",
    performer: "Мария Волкова",
    details: "По видеосвязи разбираем две задачи по производным и интегралам. Студент самостоятельно решает похожую задачу и получает обратную связь.",
    result: "Конспект с ходом разбора и одна задача для самостоятельной практики.",
    price: 1200,
    minutes: 60,
  },
  {
    id: "python",
    title: "Консультация по Python",
    subject: "Программирование",
    format: "Репетиторство",
    performer: "Алексей Орлов",
    details: "По видеосвязи разбираем один скрипт студента объёмом до 100 строк, читаем сообщения об ошибках и обсуждаем способы отладки.",
    result: "Заметки по разбору и короткие примеры кода для самостоятельной доработки.",
    price: 1500,
    minutes: 60,
  },
  {
    id: "graphics",
    title: "Разбор по инженерной графике",
    subject: "Инженерная графика",
    format: "Помощь с заданиями",
    performer: "Ирина Белова",
    details: "По видеосвязи разбираем построение трёх проекций детали и правила оформления учебного чертежа.",
    result: "Учебная схема с пояснениями для самостоятельного выполнения чертежа.",
    price: 1400,
    minutes: 60,
  },
] satisfies {
  id: string;
  title: string;
  subject: Subject;
  format: HelpType;
  performer: string;
  details: string;
  result: string;
  price: number;
  minutes: number;
}[];

export const examplePrice = new Intl.NumberFormat("ru-RU");
