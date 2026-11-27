import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import { 
  Database, Download, Search, ChevronLeft, ChevronRight, RefreshCw, FileText
} from 'lucide-react';

const ProcessedData = () => {
  const [datasets, setDatasets] = useState([]);
  const [selectedTable, setSelectedTable] = useState('');
  const [tableData, setTableData] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [order, setOrder] = useState('asc');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchDatasets();
  }, []);

  useEffect(() => {
    if (selectedTable) {
      fetchTableData(selectedTable, page, search, sortBy, order);
    }
  }, [selectedTable, page, sortBy, order]);

  const fetchDatasets = async () => {
    try {
      const resp = await pipelineApi.getDatasets();
      const list = resp.data.datasets || [];
      setDatasets(list);
      if (list.length > 0) {
        setSelectedTable(list[0].table_name);
      }
    } catch (err) {
      console.error('Error listing datasets:', err);
    }
  };

  const fetchTableData = async (tbl, p, s, sb, ord) => {
    try {
      setLoading(true);
      const resp = await pipelineApi.getDatasetData(tbl, {
        page: p,
        per_page: 15,
        search: s,
        sort_by: sb,
        order: ord
      });
      setTableData(resp.data);
    } catch (err) {
      console.error('Error fetching dataset content:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchTableData(selectedTable, 1, search, sortBy, order);
  };

  const handleDownload = () => {
    if (!selectedTable) return;
    window.open(pipelineApi.getDatasetDownloadUrl(selectedTable), '_blank');
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Processed Data Viewer</h2>
          <p>Inspect dynamic PostgreSQL database tables created by Pandas & Airflow ETL execution.</p>
        </div>
        {selectedTable && (
          <button className="btn btn-primary" onClick={handleDownload}>
            <Download size={16} /> Download CSV
          </button>
        )}
      </div>

      {/* Dataset / Table Selector */}
      <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', alignItems: 'center' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Select Processed Dynamic Table:</label>
            <select 
              className="form-select"
              value={selectedTable} 
              onChange={(e) => {
                setSelectedTable(e.target.value);
                setPage(1);
                setSearch('');
              }}
              style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}
            >
              <option value="" disabled>-- Select Dataset Table --</option>
              {datasets.map(d => (
                <option key={d.table_name} value={d.table_name}>
                  {d.table_name} ({(d.record_count || 0).toLocaleString()} rows)
                </option>
              ))}
            </select>
          </div>

          {/* Search Filter Form */}
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
            <input 
              type="text" 
              className="form-input" 
              placeholder="Search values in table..." 
              value={search} 
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              <Search size={16} />
            </button>
          </form>
        </div>
      </div>

      {tableData ? (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                Table: <span style={{ color: 'var(--accent-cyan)' }}>{tableData.table_name}</span>
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Total Records: <strong>{tableData.total_records.toLocaleString()}</strong> | Page {tableData.page} of {tableData.total_pages}
              </p>
            </div>

            {/* Pagination Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button 
                className="btn btn-secondary" 
                style={{ padding: '0.4rem 0.8rem' }}
                disabled={page <= 1 || loading} 
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} /> Prev
              </button>
              <span style={{ fontSize: '0.9rem', padding: '0 0.5rem' }}>{page}</span>
              <button 
                className="btn btn-secondary" 
                style={{ padding: '0.4rem 0.8rem' }}
                disabled={page >= tableData.total_pages || loading} 
                onClick={() => setPage(page + 1)}
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  {tableData.columns.map(col => (
                    <th 
                      key={col} 
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        if (sortBy === col) {
                          setOrder(order === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortBy(col);
                          setOrder('asc');
                        }
                      }}
                    >
                      {col} {sortBy === col ? (order === 'asc' ? '▲' : '▼') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableData.records.length > 0 ? (
                  tableData.records.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {tableData.columns.map(col => (
                        <td key={col} style={{ whiteSpace: 'nowrap' }}>
                          {row[col] !== null && row[col] !== undefined ? String(row[col]) : <em style={{ color: 'var(--text-muted)' }}>null</em>}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={tableData.columns.length} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No matching records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass-card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Database size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
          <h3>No Processed Datasets Found</h3>
          <p style={{ color: 'var(--text-muted)' }}>
            When a pipeline completes execution, processed records are dynamically loaded into PostgreSQL tables and will appear here.
          </p>
        </div>
      )}
    </div>
  );
};

export default ProcessedData;
