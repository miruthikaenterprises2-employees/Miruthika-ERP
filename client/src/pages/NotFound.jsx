import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Button from '../components/ui/Button';

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="rounded-2xl bg-brand-purpleLight p-5 text-brand-purple mb-5">
        <Compass className="h-12 w-12" />
      </div>
      <h1 className="text-2xl font-extrabold text-slate-900">Page Not Found</h1>
      <p className="mt-2 text-sm text-slate-500 max-w-md">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Button variant="primary" className="mt-6" onClick={() => navigate('/')}>
        Go to Dashboard
      </Button>
    </div>
  );
}
