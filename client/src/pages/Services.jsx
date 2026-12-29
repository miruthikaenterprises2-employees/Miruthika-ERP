import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, Eye, LayoutGrid, List, Briefcase, Package } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/Spinner';
import { Select } from '../components/ui/Form';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Pagination, { usePagination } from '../components/ui/Pagination';
import SearchFilterBar from '../components/common/SearchFilterBar';
import ServiceImage from '../components/common/ServiceImage';
import StatusBadge from '../components/common/StatusBadge';
import ServiceFormModal from '../components/services/ServiceFormModal';
import ServiceDetailsModal from '../components/services/ServiceDetailsModal';
import { categoryApi, serviceApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { formatPriceLabel, formatCurrency, formatNumber } from '../utils/format';
import { PRICING_TYPES } from '../utils/constants';

export default function Services() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [pricingFilter, setPricingFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [viewingService, setViewingService] = useState(null);
  const [deletingService, setDeletingService] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Handle query params (?add=1, ?category=...)
  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditingService(null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
    if (searchParams.get('category') !== null) {
      const catParam = searchParams.get('category');
      setCategoryFilter(catParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 280);
    return () => clearTimeout(t);
  }, [search]);

  const loadCategories = useCallback(async () => {
    try {
      const cats = await categoryApi.list();
      setCategories(cats);
    } catch (err) {
      toast.error(err.message || 'Could not load categories.');
    }
  }, [toast]);

  const loadServices = useCallback(async () => {
    try {
      const list = await serviceApi.list({
        search: debouncedSearch,
        categoryId: categoryFilter,
        status: statusFilter,
        pricingType: pricingFilter,
      });
      setServices(list);
    } catch (err) {
      toast.error(err.message || 'Could not load services.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, statusFilter, pricingFilter, toast]);

  useEffect(() => {
    loadCategories();
    serviceApi.list({}).then((all) => setTotalCount(all.length)).catch(() => {});
  }, [loadCategories]);

  useEffect(() => {
    setLoading(true);
    loadServices();
  }, [loadServices]);

  // Sync category dropdown selection back into URL so filter state is shareable
  const handleCategoryFilterChange = (val) => {
    setCategoryFilter(val);
    const next = new URLSearchParams(searchParams);
    if (val) next.set('category', val);
    else next.delete('category');
    setSearchParams(next, { replace: true });
  };

  const openAdd = () => {
    setEditingService(null);
    setFormOpen(true);
  };

  const openEdit = (svc) => {
    setViewingService(null);
    setEditingService(svc);
    setFormOpen(true);
  };

  const refreshAll = useCallback(() => {
    loadServices();
    loadCategories();
    serviceApi.list({}).then((all) => setTotalCount(all.length)).catch(() => {});
  }, [loadServices, loadCategories]);

  useEffect(() => {
    const handler = () => refreshAll();
    window.addEventListener('erp:data-changed', handler);
    return () => window.removeEventListener('erp:data-changed', handler);
  }, [refreshAll]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await serviceApi.remove(deletingService.id);
      toast.success('Service deleted successfully.');
      setDeletingService(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message || 'Could not delete service.');
      setDeletingService(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(search || categoryFilter || statusFilter || pricingFilter);
  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setStatusFilter('');
    setPricingFilter('');
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    setSearchParams(next, { replace: true });
  };

  const { page, setPage, totalPages, paged, pageSize } = usePagination(services, 12, [
    debouncedSearch,
    categoryFilter,
    statusFilter,
    pricingFilter,
  ]);

  return (
    <div>
      <PageHeader
        title="Service Management"
        subtitle="Manage your advertising services, pricing, images, features and availability."
        actions={
          <Button variant="primary" icon={Plus} onClick={openAdd}>
            Add Service
          </Button>
        }
      />

      {/* Filters card */}
      <div className="card p-4 mb-5 space-y-3">
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search services by name, description or feature..."
          hasFilters={hasFilters}
          onReset={resetFilters}
          right={
            <div className="hidden sm:flex items-center rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-md p-1.5 transition ${viewMode === 'grid' ? 'bg-white text-brand-purple shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                title="Grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 transition ${viewMode === 'table' ? 'bg-white text-brand-purple shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                title="Table view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          }
        >
          <Select
            value={categoryFilter}
            onChange={(e) => handleCategoryFilterChange(e.target.value)}
            className="w-full sm:w-48"
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-36"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Select
            value={pricingFilter}
            onChange={(e) => setPricingFilter(e.target.value)}
            className="w-full sm:w-44"
            aria-label="Filter by pricing type"
          >
            <option value="">All Pricing Types</option>
            {PRICING_TYPES.map((pt) => (
              <option key={pt.value} value={pt.value}>
                {pt.label}
              </option>
            ))}
          </Select>
        </SearchFilterBar>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
          <span>
            Showing <strong className="text-slate-800">{services.length}</strong> matching service(s)
            {totalCount !== services.length ? ` of ${totalCount} total` : ''}
          </span>
          {categoryFilter ? (
            <span className="text-brand-purple font-medium">
              Category: {categories.find((c) => String(c.id) === String(categoryFilter))?.name || categoryFilter}
            </span>
          ) : null}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <LoadingState label="Loading services..." />
      ) : services.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Briefcase}
            title={hasFilters ? 'No services match your filters' : 'No services yet'}
            description={hasFilters ? 'Try clearing some filters or searching with a different keyword.' : 'Add your first advertising service to start building your catalogue.'}
            actionLabel={hasFilters ? 'Clear Filters' : 'Add Service'}
            onAction={hasFilters ? resetFilters : openAdd}
            actionIcon={hasFilters ? undefined : Plus}
          />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="card overflow-hidden">
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {paged.map((svc) => (
              <div
                key={svc.id}
                className="rounded-xl border border-slate-200 overflow-hidden bg-white hover:shadow-md hover:border-brand-purple/30 transition flex flex-col group"
              >
                <div className="relative cursor-pointer" onClick={() => setViewingService(svc)}>
                  <ServiceImage src={svc.image_url} alt={svc.name} className="h-44 w-full" rounded="rounded-none" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-white/95 backdrop-blur px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm truncate max-w-[65%]">
                      {svc.category_name}
                    </span>
                    <StatusBadge status={svc.status} className="shadow-sm bg-white/95" />
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <h3
                    onClick={() => setViewingService(svc)}
                    className="font-bold text-slate-900 text-base leading-snug line-clamp-2 cursor-pointer hover:text-brand-purple transition"
                  >
                    {svc.name}
                  </h3>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-extrabold text-brand-purple">
                      {svc.pricing_type === 'custom_quote' ? 'Custom Quote' : formatPriceLabel(svc)}
                    </p>
                    <Badge className="bg-slate-100 text-slate-600 border-slate-200">
                      <Package className="h-3 w-3" /> MOQ: {formatNumber(svc.moq)}
                    </Badge>
                  </div>

                  {svc.description ? (
                    <p className="mt-2 text-xs text-slate-500 line-clamp-2 leading-relaxed">{svc.description}</p>
                  ) : null}

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2">
                    <Button variant="outline" size="sm" icon={Eye} onClick={() => setViewingService(svc)}>
                      View
                    </Button>
                    <Button variant="outline" size="sm" icon={Pencil} onClick={() => openEdit(svc)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => setDeletingService(svc)}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700 w-full"
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={services.length}
            pageSize={pageSize}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Service</th>
                  <th className="px-4 py-3.5 font-semibold">Category</th>
                  <th className="px-4 py-3.5 font-semibold">Pricing</th>
                  <th className="px-4 py-3.5 font-semibold">MOQ</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((svc) => (
                  <tr key={svc.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <ServiceImage src={svc.image_url} alt={svc.name} className="h-12 w-16" />
                        <div>
                          <p className="font-semibold text-slate-900">{svc.name}</p>
                          <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">{svc.description || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{svc.category_name}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-brand-purple text-xs">{formatPriceLabel(svc)}</p>
                      <span className="text-[10px] text-slate-400">
                        {svc.pricing_type === 'fixed' ? 'Fixed Price' : svc.pricing_type === 'starting_from' ? 'Starting From' : 'Custom Quote'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">{formatNumber(svc.moq)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={svc.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setViewingService(svc)} className="rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-brand-purple" title="View">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => openEdit(svc)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setDeletingService(svc)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={services.length}
            pageSize={pageSize}
          />
        </div>
      )}

      <ServiceFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        service={editingService}
        categories={categories}
        onSaved={refreshAll}
      />

      <ServiceDetailsModal
        open={Boolean(viewingService)}
        onClose={() => setViewingService(null)}
        service={viewingService}
        onEdit={openEdit}
        onDeleted={refreshAll}
      />

      <ConfirmDialog
        open={Boolean(deletingService)}
        onClose={() => setDeletingService(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Service?"
        message={`Are you sure you want to delete "${deletingService?.name}"? Services used in saved advertisements must be removed from those ads first.`}
      />
    </div>
  );
}
