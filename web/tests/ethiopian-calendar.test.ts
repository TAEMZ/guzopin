import assert from "node:assert/strict";
import { toEthiopianDateTime, isEthiopianLeapYear } from "../src/lib/ethiopian-calendar";

// 1. Canonical test case: 2026-12-12T01:24+03:00
const sample = toEthiopianDateTime("2026-12-12T01:24:00+03:00");
assert.equal(sample.year, 2019);
assert.equal(sample.month, 4);
assert.equal(sample.day, 3);
assert.equal(sample.monthNameEn, "Tahsas");
assert.equal(sample.monthNameAm, "ታኅሣሥ");
assert.equal(sample.ethHour, 7);
assert.equal(sample.minute, 24);
assert.equal(sample.periodAm, "ሌሊት");
assert.equal(sample.formattedEn, "Tahsas 3, 2019");
assert.equal(sample.formattedAm, "ታኅሣሥ 3 ቀን 2019 ዓ.ም.");
assert.equal(sample.timeAm, "7:24 ሌሊት");

// Same instant in UTC (2026-12-11T22:24:00Z) must produce identical EAT result
const sampleUtc = toEthiopianDateTime("2026-12-11T22:24:00Z");
assert.deepEqual(sampleUtc, sample);

// 2. Non-leap year boundary: 2026-09-10 -> Pagumen 5, 2018
assert.equal(isEthiopianLeapYear(2018), false);
const pagumen5 = toEthiopianDateTime("2026-09-10T12:00:00+03:00");
assert.equal(pagumen5.year, 2018);
assert.equal(pagumen5.month, 13);
assert.equal(pagumen5.day, 5);
assert.equal(pagumen5.formattedEn, "Pagumen 5, 2018");
assert.equal(pagumen5.ethHour, 6);
assert.equal(pagumen5.periodAm, "ቀን");

// 3. New Year after non-leap year: 2026-09-11 -> Meskerem 1, 2019
const newYear2019 = toEthiopianDateTime("2026-09-11T06:00:00+03:00");
assert.equal(newYear2019.year, 2019);
assert.equal(newYear2019.month, 1);
assert.equal(newYear2019.day, 1);
assert.equal(newYear2019.formattedEn, "Meskerem 1, 2019");
assert.equal(newYear2019.ethHour, 12);
assert.equal(newYear2019.periodAm, "ጠዋት");

// 4. Leap year boundary: 2027-09-11 -> Pagumen 6, 2019 (2019 % 4 === 3)
assert.equal(isEthiopianLeapYear(2019), true);
const pagumen6 = toEthiopianDateTime("2027-09-11T18:30:00+03:00");
assert.equal(pagumen6.year, 2019);
assert.equal(pagumen6.month, 13);
assert.equal(pagumen6.day, 6);
assert.equal(pagumen6.formattedEn, "Pagumen 6, 2019");
assert.equal(pagumen6.ethHour, 12);
assert.equal(pagumen6.periodAm, "ማታ");

// 5. New Year after leap year: 2027-09-12 -> Meskerem 1, 2020
const newYear2020 = toEthiopianDateTime("2027-09-12T09:05:00+03:00");
assert.equal(newYear2020.year, 2020);
assert.equal(newYear2020.month, 1);
assert.equal(newYear2020.day, 1);
assert.equal(newYear2020.formattedEn, "Meskerem 1, 2020");
assert.equal(newYear2020.timeAm, "3:05 ጠዋት");

console.log("All Ethiopian calendar & 12-hour clock tests passed!");
