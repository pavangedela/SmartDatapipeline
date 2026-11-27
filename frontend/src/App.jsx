import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import CreatePipeline from './pages/CreatePipeline';
import UploadFiles from './pages/UploadFiles';
import MyPipelines from './pages/MyPipelines';
import PipelineMonitor from './pages/PipelineMonitor';
import DataQuality from './pages/DataQuality';
import ProcessedData from './pages/ProcessedData';
import PipelineHistory from './pages/PipelineHistory';
import RelationshipDetector from './pages/RelationshipDetector';
import CSVTransformer from './pages/CSVTransformer';

function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [selectedPipelineId, setSelectedPipelineId] = useState(null);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <Dashboard setActivePage={setActivePage} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'create-pipeline':
        return <CreatePipeline setActivePage={setActivePage} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'upload-files':
        return <UploadFiles selectedPipelineId={selectedPipelineId} setSelectedPipelineId={setSelectedPipelineId} setActivePage={setActivePage} />;
      case 'my-pipelines':
        return <MyPipelines setActivePage={setActivePage} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'pipeline-monitor':
        return <PipelineMonitor selectedPipelineId={selectedPipelineId} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'data-quality':
        return <DataQuality selectedPipelineId={selectedPipelineId} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'relationships':
        return <RelationshipDetector selectedPipelineId={selectedPipelineId} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'processed-data':
        return <ProcessedData />;
      case 'pipeline-history':
        return <PipelineHistory selectedPipelineId={selectedPipelineId} setSelectedPipelineId={setSelectedPipelineId} />;
      case 'csv-transformer':
        return <CSVTransformer />;
      default:
        return <Dashboard setActivePage={setActivePage} setSelectedPipelineId={setSelectedPipelineId} />;
    }
  };

  return (
    <div className="app-container">
      <Sidebar activePage={activePage} setActivePage={setActivePage} />
      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  );
}

export default App;
