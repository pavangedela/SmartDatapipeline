import React from 'react';
import { 
  LayoutDashboard, 
  PlusCircle, 
  Upload, 
  Layers, 
  Activity, 
  CheckCircle2, 
  Database, 
  History, 
  GitMerge,
  Wand2
} from 'lucide-react';

const Sidebar = ({ activePage, setActivePage }) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'create-pipeline', label: 'Create Pipeline', icon: PlusCircle },
    { id: 'upload-files', label: 'Upload Files', icon: Upload },
    { id: 'my-pipelines', label: 'My Pipelines', icon: Layers },
    { id: 'pipeline-monitor', label: 'Pipeline Monitor', icon: Activity },
    { id: 'data-quality', label: 'Data Quality', icon: CheckCircle2 },
    { id: 'relationships', label: 'Relationships', icon: GitMerge },
    { id: 'processed-data', label: 'Processed Data', icon: Database },
    { id: 'pipeline-history', label: 'Pipeline History', icon: History },
    { id: 'csv-transformer', label: 'CSV Cleaner', icon: Wand2 },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo-icon">
          <Activity size={22} />
        </div>
        <div className="sidebar-brand">
          <h1>Smart Pipeline</h1>
          <p>Event-Driven Data ETL</p>
        </div>
      </div>
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
