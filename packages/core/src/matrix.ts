/**
 * Расчёт матрицы по дате рождения: 22 энергии.
 *
 * Схема точек:
 *
 *            B (месяц)
 *       F           G
 *  A (день)    E    C (год)
 *       I           H
 *            D
 *
 * A, B, C, D — прямой квадрат, F, G, H, I — диагональный, E — центр.
 * Внутренние точки на линиях к центру: X2 = X + E (ближе к центру), X1 = X + X2.
 *
 * Формулы сверены с готовым разбором партнёра (личные данные в репозиторий не кладём):
 * совпали визитка, таланты, зона комфорта, денежный канал, канал отношений,
 * кармический хвост и все три предназначения.
 */

export type Energy = number; // 1..22

/** Свести число к диапазону 1..22: пока больше 22, складываем цифры. */
export function reduce(n: number): Energy {
  if (!Number.isInteger(n) || n < 1) throw new Error(`reduce: ожидается целое > 0, получено ${n}`);
  let x = n;
  while (x > 22) x = String(x).split('').reduce((s, d) => s + Number(d), 0);
  return x;
}

export interface BirthDate {
  day: number;
  month: number;
  year: number;
}

export function parseBirthDate(input: string): BirthDate {
  // принимает YYYY-MM-DD (input type=date) или DD.MM.YYYY
  let m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let day: number, month: number, year: number;
  if (m) {
    year = +m[1]; month = +m[2]; day = +m[3];
  } else {
    m = input.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!m) throw new Error('Неверный формат даты');
    day = +m[1]; month = +m[2]; year = +m[3];
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    throw new Error('Такой даты не существует');
  }
  if (year < 1900 || d.getTime() > Date.now()) throw new Error('Дата вне допустимого диапазона');
  return { day, month, year };
}

export interface Matrix {
  // основные точки
  A: Energy; B: Energy; C: Energy; D: Energy; E: Energy;
  F: Energy; G: Energy; H: Energy; I: Energy;
  // внутренние точки на линиях к центру
  A1: Energy; A2: Energy; B1: Energy; B2: Energy;
  C1: Energy; C2: Energy; D1: Energy; D2: Energy;
  // денежная и любовная линии
  balance: Energy; // точка равновесия (C2 + D2)
  money: Energy;   // денежная точка (balance + C2)
  love: Energy;    // точка отношений (balance + D2)
  // предназначения
  sky: Energy; earth: Energy; personal: Energy;
  male: Energy; female: Energy; social: Energy;
  spiritual: Energy;
}

export function calcMatrix(date: BirthDate | string): Matrix {
  const { day, month, year } = typeof date === 'string' ? parseBirthDate(date) : date;
  const A = reduce(day);
  const B = reduce(month);
  const C = reduce(String(year).split('').reduce((s, d) => s + Number(d), 0));
  const D = reduce(A + B + C);
  const E = reduce(A + B + C + D);
  const F = reduce(A + B);
  const G = reduce(B + C);
  const H = reduce(C + D);
  const I = reduce(D + A);

  const A2 = reduce(A + E), A1 = reduce(A + A2);
  const B2 = reduce(B + E), B1 = reduce(B + B2);
  const C2 = reduce(C + E), C1 = reduce(C + C2);
  const D2 = reduce(D + E), D1 = reduce(D + D2);

  const balance = reduce(C2 + D2);
  const money = reduce(balance + C2);
  const love = reduce(balance + D2);

  const sky = reduce(B + D);
  const earth = reduce(A + C);
  const personal = reduce(sky + earth);
  const male = reduce(F + H);
  const female = reduce(G + I);
  const social = reduce(male + female);
  const spiritual = reduce(personal + social);

  return {
    A, B, C, D, E, F, G, H, I,
    A1, A2, B1, B2, C1, C2, D1, D2,
    balance, money, love,
    sky, earth, personal, male, female, social, spiritual,
  };
}

export type PointKey = keyof Matrix;

/** Кармический хвост: три числа снизу, от внешней точки к центру (D, D1, D2). */
export function karmicTail(m: Matrix): [Energy, Energy, Energy] {
  return [m.D, m.D1, m.D2];
}

/** Полных лет на дату `on`. */
export function ageOn(birth: BirthDate, on: Date = new Date()): number {
  let age = on.getUTCFullYear() - birth.year;
  const beforeBirthday =
    on.getUTCMonth() + 1 < birth.month ||
    (on.getUTCMonth() + 1 === birth.month && on.getUTCDate() < birth.day);
  if (beforeBirthday) age -= 1;
  return age;
}
