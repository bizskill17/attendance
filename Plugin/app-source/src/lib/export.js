import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { toast } from '@/components/ui/use-toast';
import * as XLSX from 'xlsx';

const formatAmount = (amount) => {
  if (typeof amount !== 'number') return amount;
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export const exportToCSV = (columns, data, filename) => {
  if (!data || data.length === 0) {
    toast({ title: "No Data", description: "There is no data to export.", variant: "destructive" });
    return;
  }

  const headers = columns.map(c => c.header);
  
  const dataForSheet = data.map(row => {
    const newRow = {};
    columns.forEach(col => {
      newRow[col.header] = row[col.accessor] || '';
    });
    return newRow;
  });

  const worksheet = XLSX.utils.json_to_sheet(dataForSheet, { header: headers });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
  XLSX.writeFile(workbook, `${filename}.xlsx`);

  toast({ title: "Export Successful", description: `${filename}.xlsx has been downloaded.` });
};

export const exportToPDF = (columns, data, filename, title) => {
  if (!data || data.length === 0) {
    toast({ title: "No Data", description: "There is no data to export.", variant: "destructive" });
    return;
  }

  const doc = new jsPDF({
    orientation: 'landscape'
  });

  doc.text(title, 14, 16);

  const tableColumn = columns.map(col => col.header);
  const tableRows = data.map(row => columns.map(col => {
    let value = row[col.accessor] || '';
    if (col.header.toLowerCase().includes('salary')) {
      const numValue = parseFloat(String(value).replace(/[^0-9.-]+/g,""));
       if (!isNaN(numValue)) {
         return formatAmount(numValue);
       }
    }
    return value;
  }));

  doc.autoTable({
    head: [tableColumn],
    body: tableRows,
    startY: 20,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [22, 163, 74]
    },
    didParseCell: function(data) {
      const isAmountColumn = columns[data.column.index]?.header.toLowerCase().includes('salary');
      if (isAmountColumn) {
        data.cell.styles.halign = 'right';
      }
    }
  });

  doc.save(`${filename}.pdf`);
  toast({ title: "Export Successful", description: `${filename}.pdf has been downloaded.` });
};
