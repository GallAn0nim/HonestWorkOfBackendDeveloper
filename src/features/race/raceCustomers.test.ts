import { describe, expect, it } from 'vitest';
import { seatCustomers } from './raceCustomers';

describe('seatCustomers', () => {
  it('seats 20 customers in four rows of five', () => {
    const { seats, rows, radius } = seatCustomers(20);

    expect(rows).toEqual([34, 45, 56, 67]);
    expect(seats.slice(0, 6)).toEqual([
      { x: 12, y: 34 },
      { x: 23, y: 34 },
      { x: 34, y: 34 },
      { x: 45, y: 34 },
      { x: 56, y: 34 },
      { x: 12, y: 45 },
    ]);
    expect(radius).toBe(3);
  });

  it.each([1, 3, 7, 21, 50, 200])('seats %i customers inside the same area without overlap', (customers) => {
    const { seats, radius } = seatCustomers(customers);

    expect(seats).toHaveLength(customers);
    seats.forEach((seat, index) => {
      expect(seat.x).toBeGreaterThanOrEqual(12);
      expect(seat.x).toBeLessThanOrEqual(56.001);
      expect(seat.y).toBeGreaterThanOrEqual(33.999);
      expect(seat.y).toBeLessThanOrEqual(67.001);
      seats.slice(index + 1).forEach((other) => {
        expect(Math.hypot(seat.x - other.x, seat.y - other.y)).toBeGreaterThan(2 * radius);
      });
    });
  });
});
