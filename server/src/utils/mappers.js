function mapService(row) {
  if (!row) return null;
  const hasImage = Boolean(Number(row.has_image));
  return {
    id: row.id,
    name: row.name,
    category_id: row.category_id,
    category_name: row.category_name || '',
    description: row.description || '',
    pricing_type: row.pricing_type,
    price: Number(row.price || 0),
    moq: Number(row.moq ?? 1),
    has_image: hasImage,
    image_url: hasImage ? `/api/services/${row.id}/image?v=${encodeURIComponent(row.updated_at || '')}` : null,
    features: row.features || '',
    notes: row.notes || '',
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapEnquiry(row) {
  if (!row) return null;
  return {
    ...row,
    budget: row.budget === null || row.budget === undefined ? null : Number(row.budget),
    next_follow_up_date: row.next_follow_up_date || '',
  };
}

module.exports = { mapService, mapEnquiry };
