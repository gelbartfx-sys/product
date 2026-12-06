import { reduce, type Energy, type Matrix } from './matrix.js';

/**
 * Шкала возраста по внешнему кругу матрицы.
 * Восемь главных точек через каждые 10 лет: A=0, F=10, B=20, G=30, C=40, H=50, D=60, I=70, снова A=80.
 * Каждый десятилетний отрезок делится на 8 частей по 1,25 года:
 *   середина = P + Q (5 лет), четверти = P + середина и середина + Q, восьмые — между ними.
 */
export interface AgePoint {
  age: number; // начало периода, годы (шаг 1.25)
  energy: Energy;
  main: boolean; // главная точка (каждые 10 лет)
}

const ORDER: (keyof Matrix)[] = ['A', 'F', 'B', 'G', 'C', 'H', 'D', 'I'];

export function ageScale(m: Matrix): AgePoint[] {
  const out: AgePoint[] = [];
  for (let i = 0; i < 8; i++) {
    const P = m[ORDER[i]];
    const Q = m[ORDER[(i + 1) % 8]];
    const mid = reduce(P + Q);
    const q1 = reduce(P + mid);
    const q3 = reduce(mid + Q);
    const segment = [P, reduce(P + q1), q1, reduce(q1 + mid), mid, reduce(mid + q3), q3, reduce(q3 + Q)];
    segment.forEach((energy, j) => out.push({ age: i * 10 + j * 1.25, energy, main: j === 0 }));
  }
  return out;
}

/**
 * Энергии периода для возраста: текущая точка шкалы, следующая и ближайшая главная.
 * Используется в блоке «Прогноз на год».
 */
export function periodForAge(m: Matrix, age: number) {
  const scale = ageScale(m);
  const a = ((age % 80) + 80) % 80;
  let idx = scale.findIndex((p, i) => a >= p.age && (i === scale.length - 1 || a < scale[i + 1].age));
  if (idx < 0) idx = 0;
  const current = scale[idx];
  const next = scale[(idx + 1) % scale.length];
  const decadeStart = scale[Math.floor(idx / 8) * 8];
  return { current, next, decade: decadeStart };
}
