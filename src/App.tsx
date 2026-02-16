import { useState, useEffect, useMemo } from 'react';
import './index.css';
import { loadWardsFromKML, generatePointsInWard, type Ward } from './utils/geo';
import MapComponent from './components/Map';
import {
  Download, Calculator, Trash2,
  RefreshCw, Search,
  MapPin, Layers, X, CheckSquare, ArrowRight, Divide
} from 'lucide-react';
import { saveAs } from 'file-saver';

function App() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedWardIds, setSelectedWardIds] = useState<string[]>([]);

  // Stores individual counts for each ward ID
  const [wardCounts, setWardCounts] = useState<{ [key: string]: number }>({});

  const [generatedPoints, setGeneratedPoints] = useState<any[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingWards, setLoadingWards] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Default global count for bulk updates
  const [globalCount, setGlobalCount] = useState<number>(10);

  useEffect(() => {
    // Load KML on mount
    const fetchKML = async () => {
      try {
        const data = await loadWardsFromKML('/Area Features.kml');
        setWards(data);

        // Initialize counts
        const initialCounts: { [key: string]: number } = {};
        data.forEach(w => {
          initialCounts[w.id] = 10;
        });
        setWardCounts(initialCounts);

      } catch (err) {
        console.error("Failed to load KML", err);
      } finally {
        setLoadingWards(false);
      }
    };
    fetchKML();
  }, []);

  const handleGlobalCountChange = (val: number) => {
    setGlobalCount(val);
  };

  const applyBulkCount = () => {
    // Apply globalCount to either selected wards or ALL wards if none selected
    const targetIds = selectedWardIds.length > 0 ? selectedWardIds : wards.map(w => w.id);

    setWardCounts(prev => {
      const next = { ...prev };
      targetIds.forEach(id => {
        next[id] = globalCount;
      });
      return next;
    });
  };

  const handleWardCountChange = (id: string, val: number) => {
    setWardCounts(prev => ({
      ...prev,
      [id]: val
    }));
  };

  const handleGenerate = () => {
    setIsGenerating(true);
    // Use timeout to allow UI to update (show spinner) before heavy calculation
    setTimeout(() => {
      let newPoints: any[] = [];

      const targetWards = selectedWardIds.length === 0
        ? wards
        : wards.filter(w => selectedWardIds.includes(w.id));

      targetWards.forEach(ward => {
        try {
          // Use specific count for this ward
          const count = wardCounts[ward.id] || globalCount;
          const points = generatePointsInWard(ward.geometry, count);

          // add ward properties to points
          points.forEach(p => {
            p.properties = { ...p.properties, wardId: ward.id, wardName: ward.name };
          });
          newPoints = [...newPoints, ...points];
        } catch (e) {
          console.error(`Error generating for ward ${ward.id}`, e);
        }
      });

      setGeneratedPoints(newPoints);
      setIsGenerating(false);
    }, 100);
  };

  const distributeBulkCount = () => {
    // Distribute globalCount among selected wards (or all if none selected)
    const targetIds = selectedWardIds.length > 0 ? selectedWardIds : wards.map(w => w.id);
    const count = targetIds.length;

    if (count === 0) return;

    const perWard = Math.floor(globalCount / count);
    const remainder = globalCount % count;

    setWardCounts(prev => {
      const next = { ...prev };
      targetIds.forEach((id, index) => {
        // Distribute remainder to first few wards
        let val = perWard;
        if (index < remainder) val += 1;
        next[id] = val;
      });
      return next;
    });
  };

  const clearPoints = () => {
    setGeneratedPoints([]);
  }

  const toggleWardSelection = (id: string) => {
    setSelectedWardIds(prev => {
      if (prev.includes(id)) return prev.filter(w => w !== id);
      return [...prev, id];
    });
  };

  const toggleSelectAll = () => {
    if (selectedWardIds.length >= filteredWards.length && filteredWards.length > 0) {
      const filteredIds = filteredWards.map(w => w.id);
      setSelectedWardIds(prev => prev.filter(id => !filteredIds.includes(id)));
    } else {
      const filteredIds = filteredWards.map(w => w.id);
      const newSelection = new Set([...selectedWardIds, ...filteredIds]);
      setSelectedWardIds(Array.from(newSelection));
    }
  };

  const downloadGeoJSON = () => {
    const fc = {
      type: "FeatureCollection",
      features: generatedPoints
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/json' });
    saveAs(blob, `generated_pois_${generatedPoints.length}.geojson`);
  };

  const downloadCSV = () => {
    // defined headers from user request
    const headers = [
      "S.No.", "Customer ID", "Customer Name", "Gender", "Mobile Number",
      "Property Name", "Property Description", "Party Name", "Property Number",
      "House Number", "Floor", "Building", "Zone/Circle", "Ward Name",
      "Property Type Name", "Property Sub-Type Name", "Created Date",
      "Created Time", "Service Start Date", "Gazette Monthly Rate",
      "Revised Monthly Rate", "Customer Pending Dues", "Supervisor Name",
      "Supervisor ID", "Supervisor Number", "Notice Issued Date",
      "Challan Issued Date", "Latitude", "Longitude"
    ];

    let csv = headers.join(",") + "\n";

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB'); // DD/MM/YYYY
    const timeStr = now.toLocaleTimeString('en-US', { hour12: false }); // HH:MM:SS

    generatedPoints.forEach((p, index) => {
      const [lon, lat] = p.geometry.coordinates;
      const wardName = p.properties.wardName ? `"${p.properties.wardName.replace(/"/g, '""')}"` : "NA";
      const wardId = p.properties.wardId || "NA";

      // Map to columns
      const row = [
        index + 1,        // S.No.
        "NA",             // Customer ID
        "NA",             // Customer Name
        "NA",             // Gender
        "NA",             // Mobile Number
        "NA",             // Property Name
        "NA",             // Property Description
        "NA",             // Party Name
        `"${wardId}-${index + 1}"`, // Property Number (Generated ID)
        "NA",             // House Number
        "NA",             // Floor
        "NA",             // Building
        wardId,           // Zone/Circle ~ Ward ID
        wardName,         // Ward Name
        "NA",             // Property Type Name
        "NA",             // Property Sub-Type Name
        dateStr,          // Created Date
        timeStr,          // Created Time
        "NA",             // Service Start Date
        "NA",             // Gazette Monthly Rate
        "NA",             // Revised Monthly Rate
        "NA",             // Customer Pending Dues
        "NA",             // Supervisor Name
        "NA",             // Supervisor ID
        "NA",             // Supervisor Number
        "NA",             // Notice Issued Date
        "NA",             // Challan Issued Date
        lat,              // Latitude
        lon               // Longitude
      ];

      csv += row.join(",") + "\n";
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, `poi_export_${generatedPoints.length}.csv`);
  };

  const sortedWards = useMemo(() => {
    return [...wards].sort((a, b) => {
      const aId = parseInt(a.id);
      const bId = parseInt(b.id);
      if (!isNaN(aId) && !isNaN(bId)) return aId - bId;
      return a.id.localeCompare(b.id);
    });
  }, [wards]);

  const filteredWards = useMemo(() => {
    if (!searchQuery) return sortedWards;
    return sortedWards.filter(w =>
      w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.id.includes(searchQuery)
    );
  }, [sortedWards, searchQuery]);


  // Derived state for UI
  const totalTargetWards = selectedWardIds.length || wards.length;

  // Calculate estimated total based on INDIVIDUAL counts
  const estimatedTotalPoints = useMemo(() => {
    const targets = selectedWardIds.length === 0 ? wards : wards.filter(w => selectedWardIds.includes(w.id));
    return targets.reduce((acc, w) => acc + (wardCounts[w.id] || 0), 0);
  }, [selectedWardIds, wards, wardCounts]);

  return (
    <div className="app-container">

      {/* SIDEBAR */}
      <aside className="sidebar">

        {/* Header */}
        <div className="sidebar-header">
          <div className="header-title-row">
            <div className="icon-container">
              <MapPin className="text-white" size={24} />
            </div>
            <h1 className="header-title">POI Generator</h1>
          </div>
          <p className="header-subtitle">Generate spatial data for analysis.</p>
        </div>

        {/* Quick Stats */}
        <div className="stats-grid">
          <div className="stat-item">
            <div className="stat-label text-slate-400">Wards</div>
            <div className="stat-value text-slate-200">{wards.length}</div>
          </div>
          <div className="stat-item">
            <div className="stat-label text-blue-400">Target</div>
            <div className="stat-value text-blue-400">{totalTargetWards}</div>
          </div>
          <div className="stat-item">
            <div className="stat-label text-emerald-400">Points</div>
            <div className="stat-value text-emerald-400">{generatedPoints.length}</div>
          </div>
        </div>

        {/* Lists & Controls */}
        <div className="ward-list">

          <div className="controls-area">
            {/* Search */}
            <div className="search-container">
              <Search className="search-icon" size={16} />
              <input
                type="text"
                placeholder="Search wards..."
                className="search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="clear-search-btn">
                  <X size={14} />
                </button>
              )}
            </div>

            {/* List Header */}
            <div className="list-header">
              <span>{filteredWards.length} Wards Found</span>
              <button onClick={toggleSelectAll} className="select-all-btn">
                {selectedWardIds.length > 0 && selectedWardIds.length >= filteredWards.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>
          </div>

          <div className="ward-list-scrollable">
            {loadingWards ? (
              <div className="empty-state">
                <RefreshCw className="spin" size={24} />
                <span style={{ marginTop: '0.5rem' }}>Loading Geometry...</span>
              </div>
            ) : filteredWards.length === 0 ? (
              <div className="empty-state">
                <span>No wards match your search</span>
              </div>
            ) : (
              // Pass counts and handler to render function
              wardlistRender(filteredWards, selectedWardIds, wardCounts, toggleWardSelection, handleWardCountChange)
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="sidebar-footer">

          <div className="config-row">
            <div className="config-col" style={{ flex: 2 }}>
              <label className="config-label">
                {selectedWardIds.length > 0 ? `Manage ${selectedWardIds.length} Selected` : "Manage All Wards"}
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <div className="input-wrapper" style={{ flex: 1 }}>
                  <Calculator className="input-icon" />
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    className="number-input"
                    value={globalCount}
                    onChange={(e) => handleGlobalCountChange(parseInt(e.target.value) || 0)}
                    placeholder="Count"
                  />
                </div>

                <button
                  onClick={applyBulkCount}
                  className="btn btn-secondary"
                  title="Apply to Each Ward"
                  style={{ padding: '0.5rem', height: '100%', minWidth: '40px' }}
                >
                  <ArrowRight size={18} />
                </button>

                <button
                  onClick={distributeBulkCount}
                  className="btn btn-secondary"
                  title="Split Among Wards"
                  style={{ padding: '0.5rem', height: '100%', minWidth: '40px' }}
                >
                  <Divide size={18} />
                </button>
              </div>
            </div>
            <div className="config-col right" style={{ flex: 1 }}>
              <div className="config-label">EST. GENERATION</div>
              <div className="stat-display">
                {estimatedTotalPoints.toLocaleString()} <span style={{ fontSize: '0.7em', color: '#64748b' }}>PTS</span>
              </div>
            </div>
          </div>

          <div className="action-buttons">
            <button
              onClick={handleGenerate}
              disabled={isGenerating || loadingWards || estimatedTotalPoints <= 0}
              className="btn btn-primary"
            >
              {isGenerating ? <RefreshCw className="spin" size={18} /> : <Layers size={18} />}
              <span>{isGenerating ? 'GENERATE...' : 'GENERATE'}</span>
            </button>

            {generatedPoints.length > 0 && (
              <button
                onClick={clearPoints}
                className="btn btn-secondary"
                title="Clear Generated Points"
              >
                <Trash2 size={20} />
              </button>
            )}
          </div>

          {generatedPoints.length > 0 && (
            <div className="export-row">
              <button onClick={downloadGeoJSON} className="btn-export btn-export-green">
                <Download size={14} />
                <span>GEOJSON</span>
              </button>
              <button onClick={downloadCSV} className="btn-export btn-export-blue">
                <Download size={14} />
                <span>CSV FILE</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Map */}
      <main className="main-content">
        <div className="map-container-wrapper">
          <MapComponent
            wards={wards}
            points={generatedPoints}
            selectedWardIds={selectedWardIds}
          />
        </div>

        {/* Legend Overlay */}
        <div className="map-overlay">
          <div className="legend-card">
            <div className="legend-item">
              <span className="legend-dot blue"></span>
              <span className="legend-text">Boundaries</span>
            </div>
            <div className="legend-divider"></div>
            <div className="legend-item">
              <span className="legend-dot red"></span>
              <span className="legend-text">Generated POIs</span>
            </div>
          </div>
        </div>
      </main>

    </div>
  );
}

// Helper to render list efficiently
function wardlistRender(
  filteredWards: Ward[],
  selectedIds: string[],
  wardCounts: { [key: string]: number },
  toggle: (id: string) => void,
  onCountChange: (id: string, val: number) => void
) {
  return filteredWards.map(w => {
    const isSelected = selectedIds.includes(w.id);
    const count = wardCounts[w.id] || 0;

    return (
      <div
        key={w.id}
        onClick={() => toggle(w.id)}
        className={`ward-item ${isSelected ? 'selected' : ''}`}
      >
        <div className="ward-item-content">
          <div className="ward-check-icon">
            {isSelected && <CheckSquare size={14} />}
          </div>
          <div className="ward-info">
            <span className="ward-name">{w.name}</span>
            <span className="ward-id">ID: {w.id}</span>
          </div>
        </div>

        {/* Input for specific count - stop propagation so selecting input doesn't toggle row */}
        <div className="ward-input-container" onClick={(e) => e.stopPropagation()}>
          <input
            type="number"
            className="ward-count-input"
            value={count}
            onChange={(e) => onCountChange(w.id, parseInt(e.target.value) || 0)}
            title="Household Count for this Ward"
          />
        </div>
      </div>
    );
  });
}

export default App;
