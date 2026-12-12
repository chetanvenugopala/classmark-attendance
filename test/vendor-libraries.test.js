const test = require('node:test');
const assert = require('node:assert/strict');
const { jsPDF } = require('jspdf');
const XLSX = require('xlsx');

test('upgraded PDF and spreadsheet libraries still produce export data', () => {
  const pdf = new jsPDF();
  pdf.text('Classmark report', 10, 10);
  assert.ok(pdf.output('arraybuffer').byteLength > 0);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Subject'], ['Math']]), 'Overview');
  assert.ok(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }).byteLength > 0);
});
