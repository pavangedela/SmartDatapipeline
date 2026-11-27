import React from 'react';
import { Clock, Play, CheckCircle, AlertTriangle, Loader2 } from 'lucide-react';

const StatusBadge = ({ status }) => {
  const getStatusConfig = (st) => {
    switch (st ? st.toUpperCase() : '') {
      case 'WAITING_FOR_FILES':
        return { label: 'WAITING FOR FILES', className: 'badge-waiting', icon: Clock };
      case 'READY':
        return { label: 'READY', className: 'badge-ready', icon: Play };
      case 'RUNNING':
      case 'VALIDATING':
      case 'PROCESSING':
      case 'LOADING':
        return { label: st.toUpperCase(), className: 'badge-running', icon: Loader2 };
      case 'SUCCESS':
      case 'COMPLETED':
        return { label: 'SUCCESS', className: 'badge-success', icon: CheckCircle };
      case 'FAILED':
        return { label: 'FAILED', className: 'badge-failed', icon: AlertTriangle };
      default:
        return { label: st || 'UNKNOWN', className: 'badge-waiting', icon: Clock };
    }
  };

  const config = getStatusConfig(status);
  const Icon = config.icon;

  return (
    <span className={`badge ${config.className}`}>
      <Icon size={12} className={status === 'RUNNING' ? 'animate-spin' : ''} />
      {config.label}
    </span>
  );
};

export default StatusBadge;
