import { useEffect, useState, useMemo, useRef } from 'react';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import Loader from '../components/Loader';
import AutocompleteInput from '../components/AutocompleteInput';
import {
  getStockMovements,
  getStockItems,
  createStockMovement,
} from '../services/dataService';

const formatNumber = (value) => new Intl.NumberFormat('tr-TR').format(value || 0);

const MOVEMENT_TYPES = {
  stockIn: { label: 'Stok Girişi', icon: '📥', color: 'success' },
  stockOut: { label: 'Stok Çıkışı', icon: '📤', color: 'danger' },
  reserve: { label: 'Rezervasyon', icon: '🔒', color: 'warning' },
  release: { label: 'Rezerv İptal', icon: '🔓', color: 'info' },
  consume: { label: 'Üretime Alındı', icon: '🏭', color: 'primary' },
};

const ENTRY_REASONS = [
  { value: 'sayim', label: 'Sayım Düzeltme' },
  { value: 'siparis', label: 'Sipariş Teslimi' },
  { value: 'bayi', label: "Bayi'den Alım" },
  { value: 'iade', label: 'İade' },
  { value: 'diger', label: 'Diğer' },
];

const EXIT_REASONS = [
  { value: 'fire', label: 'Fire / Kayıp' },
  { value: 'sayim', label: 'Sayım Düzeltme' },
  { value: 'bayi', label: "Bayi'ye Verildi" },
  { value: 'hurda', label: 'Hurda' },
  { value: 'diger', label: 'Diğer' },
];

const defaultEntryLine = {
  itemId: '',
  productCode: '',
  colorCode: '',
  name: '',
  qty: 1,
  unit: 'boy',
};

const StokHareketler = () => {
  const [movements, setMovements] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  // Entry modal (Stok Girişi)
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryLines, setEntryLines] = useState([{ ...defaultEntryLine }]);
  const [entryReason, setEntryReason] = useState('sayim');
  const [entryNote, setEntryNote] = useState('');
  const [entryOperator, setEntryOperator] = useState('');

  // Exit modal (Stok Çıkışı)
  const [exitOpen, setExitOpen] = useState(false);
  const [exitLines, setExitLines] = useState([{ ...defaultEntryLine }]);
  const [exitReason, setExitReason] = useState('fire');
  const [exitNote, setExitNote] = useState('');
  const [exitOperator, setExitOperator] = useState('');

  const [submitting, setSubmitting] = useState(false);

  // Focus refs for keyboard navigation
  const productInputRefs = useRef([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
      try {
        setLoading(true);
        setError('');
      const [movementsData, stockData] = await Promise.all([
        getStockMovements(),
        getStockItems(),
      ]);
      setMovements(movementsData);
      setStockItems(stockData);
      } catch (err) {
      setError(err.message || 'Veriler alınamadı');
      } finally {
        setLoading(false);
      }
    };

  // Stok kalemleri autocomplete için
  const stockOptions = useMemo(() => {
    return stockItems.map((item) => ({
      id: item.id,
      productCode: item.productCode,
      colorCode: item.colorCode,
      name: item.name,
      colorName: item.colorName,
      unit: item.unit,
      available: Math.max(0, (item.onHand || 0) - (item.reserved || 0)),
      onHand: item.onHand || 0,
      displayText: `${item.productCode}-${item.colorCode} ${item.name} ${item.colorName || ''}`,
    }));
  }, [stockItems]);

  const filteredMovements = useMemo(() => {
    let data = [...movements];

    if (search) {
      const q = search.toLowerCase();
      data = data.filter(
        (m) =>
          (m.item || '').toLowerCase().includes(q) ||
          (m.productCode || '').toLowerCase().includes(q) ||
          (m.reason || '').toLowerCase().includes(q)
      );
    }

    if (typeFilter !== 'all') {
      data = data.filter((m) => m.type === typeFilter);
    }

    if (dateFilter) {
      data = data.filter((m) => m.date === dateFilter);
    }

    return data.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [movements, search, typeFilter, dateFilter]);

  const summary = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todayMovements = movements.filter((m) => m.date === today);
    const todayIn = todayMovements.filter((m) => m.type === 'stockIn').reduce((sum, m) => sum + Math.abs(m.change || 0), 0);
    const todayOut = todayMovements.filter((m) => m.type === 'stockOut' || m.type === 'consume').reduce((sum, m) => sum + Math.abs(m.change || 0), 0);
    return {
      total: movements.length,
      todayCount: todayMovements.length,
      todayIn,
      todayOut,
    };
  }, [movements]);

  // Ürün seçildiğinde (Entry)
  const handleEntryProductSelect = (index, product) => {
    if (product) {
      setEntryLines((prev) =>
        prev.map((line, i) =>
          i === index
            ? {
                ...line,
                itemId: product.id,
                productCode: product.productCode,
                colorCode: product.colorCode,
                name: product.name,
                unit: product.unit || 'boy',
              }
            : line
        )
      );
    }
  };

  // Ürün seçildiğinde (Exit)
  const handleExitProductSelect = (index, product) => {
    if (product) {
      setExitLines((prev) =>
        prev.map((line, i) =>
          i === index
            ? {
                ...line,
                itemId: product.id,
                productCode: product.productCode,
                colorCode: product.colorCode,
                name: product.name,
                unit: product.unit || 'boy',
                maxQty: product.available,
              }
            : line
        )
      );
    }
  };

  // Yeni satır ekle
  const addEntryLine = () => {
    setEntryLines((prev) => [...prev, { ...defaultEntryLine }]);
    // Focus on new input after render
    setTimeout(() => {
      const inputs = document.querySelectorAll('#entry-form .autocomplete-container input');
      if (inputs.length > 0) {
        inputs[inputs.length - 1]?.focus();
      }
    }, 100);
  };

  const addExitLine = () => {
    setExitLines((prev) => [...prev, { ...defaultEntryLine }]);
    setTimeout(() => {
      const inputs = document.querySelectorAll('#exit-form .autocomplete-container input');
      if (inputs.length > 0) {
        inputs[inputs.length - 1]?.focus();
      }
    }, 100);
  };

  // Satır kaldır
  const removeEntryLine = (index) => {
    setEntryLines((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExitLine = (index) => {
    setExitLines((prev) => prev.filter((_, i) => i !== index));
  };

  // Miktar değiştir
  const updateEntryQty = (index, qty) => {
    setEntryLines((prev) =>
      prev.map((line, i) => (i === index ? { ...line, qty: Number(qty) || 0 } : line))
    );
  };

  const updateExitQty = (index, qty) => {
    setExitLines((prev) =>
      prev.map((line, i) => (i === index ? { ...line, qty: Number(qty) || 0 } : line))
    );
  };

  // Stok Girişi Kaydet
  const saveEntry = async (e) => {
    e.preventDefault();

    const validLines = entryLines.filter((l) => l.itemId && l.qty > 0);
    if (validLines.length === 0) {
      setError('En az bir ürün ekleyin');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      const reasonLabel = ENTRY_REASONS.find((r) => r.value === entryReason)?.label || entryReason;

      for (const line of validLines) {
        await createStockMovement({
          itemId: line.itemId,
          qty: line.qty,
          type: 'stockIn',
          reason: `${reasonLabel}${entryNote ? ` - ${entryNote}` : ''}`,
          operator: entryOperator || 'Sistem',
          reference: null,
        });
      }

      // Reload data
      await loadData();

      // Reset form
      setEntryLines([{ ...defaultEntryLine }]);
      setEntryReason('sayim');
      setEntryNote('');
      setEntryOperator('');
      setEntryOpen(false);
    } catch (err) {
      setError(err.message || 'Stok girişi yapılamadı');
    } finally {
      setSubmitting(false);
    }
  };

  // Stok Çıkışı Kaydet
  const saveExit = async (e) => {
    e.preventDefault();

    const validLines = exitLines.filter((l) => l.itemId && l.qty > 0);
    if (validLines.length === 0) {
      setError('En az bir ürün ekleyin');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      const reasonLabel = EXIT_REASONS.find((r) => r.value === exitReason)?.label || exitReason;

      for (const line of validLines) {
        await createStockMovement({
          itemId: line.itemId,
          qty: line.qty,
          type: 'stockOut',
          reason: `${reasonLabel}${exitNote ? ` - ${exitNote}` : ''}`,
          operator: exitOperator || 'Sistem',
          reference: null,
        });
      }

      // Reload data
      await loadData();

      // Reset form
      setExitLines([{ ...defaultEntryLine }]);
      setExitReason('fire');
      setExitNote('');
      setExitOperator('');
      setExitOpen(false);
    } catch (err) {
      setError(err.message || 'Stok çıkışı yapılamadı');
    } finally {
      setSubmitting(false);
    }
  };

  // Klavye ile satır ekleme (Enter)
  const handleEntryKeyDown = (e, index) => {
    if (e.key === 'Enter' && entryLines[index].itemId && entryLines[index].qty > 0) {
      e.preventDefault();
      addEntryLine();
    }
  };

  const handleExitKeyDown = (e, index) => {
    if (e.key === 'Enter' && exitLines[index].itemId && exitLines[index].qty > 0) {
      e.preventDefault();
      addExitLine();
    }
  };

  // Modal açma
  const openEntryModal = () => {
    setEntryLines([{ ...defaultEntryLine }]);
    setEntryReason('sayim');
    setEntryNote('');
    setEntryOperator('');
    setError('');
    setEntryOpen(true);
  };

  const openExitModal = () => {
    setExitLines([{ ...defaultEntryLine }]);
    setExitReason('fire');
    setExitNote('');
    setExitOperator('');
    setError('');
    setExitOpen(true);
  };

  return (
    <div>
      <PageHeader
        title="Stok Hareketleri"
        subtitle="Stok giriş, çıkış ve hareket kayıtları"
        actions={
          <>
            <button className="btn btn-success" type="button" onClick={openEntryModal}>
              📥 Stok Girişi
            </button>
            <button className="btn btn-danger" type="button" onClick={openExitModal}>
              📤 Stok Çıkışı
            </button>
          </>
        }
      />

      {/* Özet Kartları */}
      <div className="stats-grid" style={{ marginBottom: 16 }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="metric-row">
            <div className="metric-icon">📋</div>
            <div>
              <div className="metric-label">Toplam Hareket</div>
              <div className="metric-value">{formatNumber(summary.total)}</div>
            </div>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="metric-row">
            <div className="metric-icon">📅</div>
            <div>
              <div className="metric-label">Bugün</div>
              <div className="metric-value">{formatNumber(summary.todayCount)}</div>
            </div>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="metric-row">
            <div className="metric-icon">📥</div>
            <div>
              <div className="metric-label">Bugün Giriş</div>
              <div className="metric-value" style={{ color: 'var(--color-success)' }}>+{formatNumber(summary.todayIn)}</div>
            </div>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="metric-row">
            <div className="metric-icon">📤</div>
            <div>
              <div className="metric-label">Bugün Çıkış</div>
              <div className="metric-value" style={{ color: 'var(--color-danger)' }}>-{formatNumber(summary.todayOut)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Filtreler */}
      <div className="filter-bar" style={{ marginBottom: 16 }}>
        <div className="filter-group">
          <label className="filter-label">Ara</label>
          <input
            className="filter-input"
            type="search"
            placeholder="Ürün, neden..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-group">
          <label className="filter-label">Hareket Tipi</label>
          <select
            className="filter-input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">Tümü</option>
            <option value="stockIn">Giriş</option>
            <option value="stockOut">Çıkış</option>
            <option value="reserve">Rezervasyon</option>
            <option value="consume">Üretim</option>
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label">Tarih</label>
          <input
            className="filter-input"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </div>
      </div>

      {/* Hata mesajı */}
      {error && (
        <div className="card error-card" style={{ marginBottom: 16 }}>
          <div className="error-title">Hata</div>
          <div className="error-message">{error}</div>
        </div>
      )}

      {/* Hareket Listesi */}
      {loading ? (
        <Loader text="Hareketler yükleniyor..." />
      ) : (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Hareket Geçmişi</h3>
            <span className="badge badge-secondary">{filteredMovements.length} kayıt</span>
          </div>
        <DataTable
          columns={[
            { label: 'Tarih', accessor: 'date' },
              {
                label: 'Ürün',
                accessor: 'item',
                render: (_, row) => (
                  <div>
                    <strong>{row.productCode || '-'}</strong>-{row.colorCode || '-'}
                    <div className="text-muted" style={{ fontSize: 12 }}>{row.item}</div>
                  </div>
                ),
              },
              {
                label: 'Tip',
                accessor: 'type',
                render: (val) => {
                  const typeInfo = MOVEMENT_TYPES[val] || { label: val, color: 'secondary' };
                  return (
                    <span className={`badge badge-${typeInfo.color}`}>
                      {typeInfo.icon} {typeInfo.label}
                    </span>
                  );
                },
              },
            {
              label: 'Miktar',
              accessor: 'change',
                render: (value) => (
                  <strong style={{ color: value >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                    {value >= 0 ? '+' : ''}{formatNumber(value)}
                  </strong>
                ),
            },
            { label: 'Neden', accessor: 'reason' },
            { label: 'Operatör', accessor: 'operator' },
            {
              label: 'Referans',
              accessor: 'reference',
                render: (val) => val || '-',
              },
            ]}
            rows={filteredMovements}
          />
        </div>
      )}

      {/* Stok Girişi Modal */}
      <Modal
        open={entryOpen}
        title="📥 Stok Girişi"
        size="xlarge"
        onClose={() => setEntryOpen(false)}
        actions={
          <>
            <button className="btn btn-secondary" type="button" onClick={() => setEntryOpen(false)}>
              İptal
            </button>
            <button
              className="btn btn-success"
              type="submit"
              form="entry-form"
              disabled={submitting || !entryLines.some((l) => l.itemId && l.qty > 0)}
            >
              {submitting ? 'Kaydediliyor...' : `📥 ${entryLines.filter((l) => l.itemId && l.qty > 0).length} Ürün Gir`}
            </button>
          </>
        }
      >
        <form id="entry-form" onSubmit={saveEntry}>
          {/* Giriş Türü ve Bilgileri */}
          <div className="grid grid-3" style={{ gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Giriş Türü</label>
              <select
                className="form-select"
                value={entryReason}
                onChange={(e) => setEntryReason(e.target.value)}
              >
                {ENTRY_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">İşlemi Yapan</label>
              <input
                className="form-input"
                value={entryOperator}
                onChange={(e) => setEntryOperator(e.target.value)}
                placeholder="İsim..."
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Not</label>
              <input
                className="form-input"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                placeholder="Açıklama..."
              />
            </div>
          </div>

          {/* Ürün Satırları */}
          <div className="card subtle-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: 14 }}>Ürünler</h4>
              <div className="text-muted" style={{ fontSize: 12 }}>
                💡 Ürün seçip miktar girdikten sonra <strong>Enter</strong> ile yeni satır ekleyin
              </div>
            </div>

            <div className="table-container" style={{ maxHeight: 300, overflow: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '40%' }}>Ürün (kod veya ad yazın)</th>
                    <th style={{ width: '25%' }}>Seçilen</th>
                    <th style={{ width: '20%' }}>Miktar</th>
                    <th style={{ width: '15%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {entryLines.map((line, index) => (
                    <tr key={index}>
                      <td>
                        <AutocompleteInput
                          value={line.productCode ? `${line.productCode}-${line.colorCode}` : ''}
                          onChange={() => {}}
                          onSelect={(opt) => handleEntryProductSelect(index, opt)}
                          options={stockOptions}
                          displayKey="displayText"
                          valueKey="id"
                          placeholder="Ürün kodu veya adı..."
                          renderOption={(opt) => (
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>
                                <strong>{opt.productCode}</strong>-{opt.colorCode} {opt.name}
                              </span>
                              <span className="text-muted">{opt.onHand} {opt.unit}</span>
                            </div>
                          )}
                          minChars={1}
                        />
                      </td>
                      <td>
                        {line.itemId ? (
                          <div style={{ fontSize: 13 }}>
                            <strong>{line.name}</strong>
                            <div className="text-muted">{line.productCode}-{line.colorCode}</div>
                          </div>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                      <td>
                        <input
                          className="form-input"
                          type="number"
                          min="0"
                          value={line.qty}
                          onChange={(e) => updateEntryQty(index, e.target.value)}
                          onKeyDown={(e) => handleEntryKeyDown(e, index)}
                          style={{ width: 100 }}
                        />
                        <span className="text-muted" style={{ marginLeft: 4, fontSize: 12 }}>{line.unit}</span>
                      </td>
                      <td>
                        {entryLines.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-danger btn-small btn-icon"
                            onClick={() => removeEntryLine(index)}
                          >
                            ✕
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 12 }}
              onClick={addEntryLine}
            >
              ➕ Satır Ekle
            </button>
          </div>
        </form>
      </Modal>

      {/* Stok Çıkışı Modal */}
      <Modal
        open={exitOpen}
        title="📤 Stok Çıkışı"
        size="xlarge"
        onClose={() => setExitOpen(false)}
        actions={
          <>
            <button className="btn btn-secondary" type="button" onClick={() => setExitOpen(false)}>
              İptal
            </button>
            <button
              className="btn btn-danger"
              type="submit"
              form="exit-form"
              disabled={submitting || !exitLines.some((l) => l.itemId && l.qty > 0)}
            >
              {submitting ? 'Kaydediliyor...' : `📤 ${exitLines.filter((l) => l.itemId && l.qty > 0).length} Ürün Çıkart`}
            </button>
          </>
        }
      >
        <form id="exit-form" onSubmit={saveExit}>
          {/* Çıkış Türü ve Bilgileri */}
          <div className="grid grid-3" style={{ gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Çıkış Türü</label>
              <select
                className="form-select"
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value)}
              >
                {EXIT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">İşlemi Yapan</label>
              <input
                className="form-input"
                value={exitOperator}
                onChange={(e) => setExitOperator(e.target.value)}
                placeholder="İsim..."
              />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Not</label>
              <input
                className="form-input"
                value={exitNote}
                onChange={(e) => setExitNote(e.target.value)}
                placeholder="Açıklama..."
              />
            </div>
          </div>

          {/* Ürün Satırları */}
          <div className="card subtle-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: 14 }}>Ürünler</h4>
              <div className="text-muted" style={{ fontSize: 12 }}>
                ⚠️ Mevcut stoktan fazla çıkış yapılamaz
              </div>
            </div>

            <div className="table-container" style={{ maxHeight: 300, overflow: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '35%' }}>Ürün (kod veya ad yazın)</th>
                    <th style={{ width: '25%' }}>Seçilen</th>
                    <th style={{ width: '15%' }}>Mevcut</th>
                    <th style={{ width: '15%' }}>Çıkış</th>
                    <th style={{ width: '10%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {exitLines.map((line, index) => (
                    <tr key={index}>
                      <td>
                        <AutocompleteInput
                          value={line.productCode ? `${line.productCode}-${line.colorCode}` : ''}
                          onChange={() => {}}
                          onSelect={(opt) => handleExitProductSelect(index, opt)}
                          options={stockOptions.filter((s) => s.available > 0)}
                          displayKey="displayText"
                          valueKey="id"
                          placeholder="Ürün kodu veya adı..."
                          renderOption={(opt) => (
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>
                                <strong>{opt.productCode}</strong>-{opt.colorCode} {opt.name}
                              </span>
                              <span style={{ color: 'var(--color-success)' }}>{opt.available} {opt.unit}</span>
                            </div>
                          )}
                          minChars={1}
                        />
                      </td>
                      <td>
                        {line.itemId ? (
                          <div style={{ fontSize: 13 }}>
                            <strong>{line.name}</strong>
                            <div className="text-muted">{line.productCode}-{line.colorCode}</div>
                          </div>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                      <td>
                        {line.maxQty !== undefined ? (
                          <strong style={{ color: 'var(--color-success)' }}>{line.maxQty}</strong>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>
                        <input
                          className="form-input"
                          type="number"
                          min="0"
                          max={line.maxQty || 999999}
                          value={line.qty}
                          onChange={(e) => updateExitQty(index, e.target.value)}
                          onKeyDown={(e) => handleExitKeyDown(e, index)}
                          style={{ width: 80 }}
                        />
                      </td>
                      <td>
                        {exitLines.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-danger btn-small btn-icon"
                            onClick={() => removeExitLine(index)}
                          >
                            ✕
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 12 }}
              onClick={addExitLine}
            >
              ➕ Satır Ekle
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default StokHareketler;
