import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Tags, Eye, Search } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/Spinner';
import { Field, Input, Textarea, ErrorBanner } from '../components/ui/Form';
import { categoryApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';

export default function Categories() {
  const navigate = useNavigate();
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await categoryApi.list();
      setCategories(list);
    } catch (err) {
      toast.error(err.message || 'Could not load categories.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) return setFormError('Category name is required.');
    setSaving(true);
    try {
      if (editing) {
        await categoryApi.update(editing.id, { name: name.trim(), description: description.trim() });
        toast.success('Category updated successfully!');
      } else {
        await categoryApi.create({ name: name.trim(), description: description.trim() });
        toast.success('Category added successfully!');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save category.');
      toast.error(err.message || 'Could not save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await categoryApi.remove(deleting.id);
      toast.success('Category deleted successfully.');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete category.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const filtered = categories.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <PageHeader
        title="Service Categories"
        subtitle="Organize your advertising services into clear categories. Pre-loaded with your 10 standard categories."
        actions={
          <Button variant="primary" icon={Plus} onClick={openAdd}>
            Add Category
          </Button>
        }
      />

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
            />
          </div>
          <p className="text-xs text-slate-500">
            Total: <span className="font-bold text-slate-700">{categories.length}</span> categories
          </p>
        </div>

        {loading ? (
          <LoadingState label="Loading categories..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Tags}
            title={search ? 'No matching categories' : 'No categories yet'}
            description={search ? 'Try a different search term.' : 'Add a service category to get started.'}
            actionLabel={!search ? 'Add Category' : undefined}
            onAction={!search ? openAdd : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5 font-semibold w-14">#</th>
                  <th className="px-4 py-3.5 font-semibold">Category Name</th>
                  <th className="px-4 py-3.5 font-semibold hidden md:table-cell">Description</th>
                  <th className="px-4 py-3.5 font-semibold text-center">Services</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((cat, idx) => (
                  <tr key={cat.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-4 text-slate-400 font-semibold">{idx + 1}</td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-brand-purpleLight text-brand-purple flex items-center justify-center shrink-0">
                          <Tags className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{cat.name}</p>
                          <p className="text-xs text-slate-500 md:hidden mt-0.5">{cat.description || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500 hidden md:table-cell max-w-xs">
                      {cat.description || '—'}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => navigate(`/services?category=${cat.id}`)}
                        className="inline-flex items-center justify-center"
                        title="View services in this category"
                      >
                        <Badge className="bg-purple-50 text-brand-purple border-purple-200 hover:bg-purple-100 cursor-pointer">
                          {cat.service_count} service{Number(cat.service_count) === 1 ? '' : 's'}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/services?category=${cat.id}`)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-brand-purple transition"
                          title="View Services"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition"
                          title="Edit Category"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(cat)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 transition"
                          title="Delete Category"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit Category' : 'Add New Category'}
        subtitle="Categories group your services for easy filtering and selection"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="category-form" loading={saving}>
              {editing ? 'Save Changes' : 'Add Category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} />
          <Field label="Category Name" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Drone Videography"
              autoFocus
            />
          </Field>
          <Field label="Description (optional)">
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what this category covers..."
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="Delete Category?"
        message={
          deleting && Number(deleting.service_count) > 0
            ? `"${deleting?.name}" contains ${deleting?.service_count} service(s). It cannot be deleted until those services are moved or removed.`
            : `Are you sure you want to delete "${deleting?.name}"? This action cannot be undone.`
        }
        confirmText="Delete Category"
      >
        {deleting && Number(deleting.service_count) > 0 ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const cid = deleting.id;
              setDeleting(null);
              navigate(`/services?category=${cid}`);
            }}
          >
            View Services in this Category
          </Button>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
