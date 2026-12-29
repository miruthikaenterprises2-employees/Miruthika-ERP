const express = require('express');
const { getDb } = require('../db/connection');
const { wrap, todayISO } = require('../utils/helpers');
const { mapEnquiry } = require('../utils/mappers');

const router = express.Router();

const ENQUIRY_SELECT = `
  SELECT e.*, COALESCE(s.name, e.interested_service_name, '') AS service_display_name,
         c.name AS category_name
  FROM enquiries e
  LEFT JOIN services s ON s.id = e.service_id
  LEFT JOIN categories c ON c.id = s.category_id
`;

router.get(
  '/',
  wrap(async (_req, res) => {
    const db = getDb();
    const today = todayISO();
    const q = (sql, ...params) => db.prepare(sql).get(...params);
    const qa = (sql, ...params) => db.prepare(sql).all(...params);

    const [
      s,
      recentRows,
      categoryBreakdown,
      statusRows,
      followUpRows,
    ] = await Promise.all([
      q(
        `SELECT
           (SELECT COUNT(*) FROM services) AS total_services,
           (SELECT COUNT(*) FROM services WHERE status = 'active') AS active_services,
           (SELECT COUNT(*) FROM categories) AS total_categories,
           (SELECT COUNT(*) FROM enquiries) AS total_enquiries,
           (SELECT COUNT(*) FROM enquiries WHERE status = 'New') AS new_enquiries,
           (SELECT COUNT(*) FROM customers) AS total_customers,
           (SELECT COUNT(*) FROM quotations) AS total_quotations,
           (SELECT COUNT(*) FROM jobs WHERE status IN ('Pending', 'In Progress')) AS active_jobs,
           (SELECT COALESCE(SUM(paid_amount), 0) FROM jobs) AS revenue_received,
           (SELECT COALESCE(SUM(GREATEST(total_amount - paid_amount, 0)), 0) FROM jobs) AS pending_balance`
      ),
      qa(`${ENQUIRY_SELECT} ORDER BY e.created_at DESC, e.id DESC LIMIT 6`),
      qa(
        `SELECT c.id, c.name, COUNT(s.id) AS service_count
         FROM categories c LEFT JOIN services s ON s.category_id = c.id
         GROUP BY c.id ORDER BY service_count DESC, c.id ASC`
      ),
      qa('SELECT status, COUNT(*) AS c FROM enquiries GROUP BY status'),
      qa(
        `${ENQUIRY_SELECT}
         WHERE COALESCE(e.next_follow_up_date, '') != ''
           AND e.next_follow_up_date <= ?
           AND e.status NOT IN ('Closed', 'Converted')
         ORDER BY e.next_follow_up_date ASC, e.id DESC
         LIMIT 6`,
        today
      ),
    ]);

    const totalServices = Number(s.total_services || 0);
    const activeServices = Number(s.active_services || 0);

    const recentEnquiries = recentRows.map((r) => ({ ...mapEnquiry(r), service_name: r.service_display_name }));

    const statusCounts = { New: 0, Contacted: 0, 'Follow-up': 0, Converted: 0, Closed: 0 };
    for (const row of statusRows) statusCounts[row.status] = Number(row.c);

    const followUpsDue = followUpRows.map((r) => ({
      ...mapEnquiry(r),
      service_name: r.service_display_name,
      is_overdue: r.next_follow_up_date < today,
    }));

    res.json({
      totalServices,
      activeServices,
      inactiveServices: totalServices - activeServices,
      totalCategories: Number(s.total_categories || 0),
      totalEnquiries: Number(s.total_enquiries || 0),
      newEnquiries: Number(s.new_enquiries || 0),
      recentEnquiries,
      categoryBreakdown,
      statusCounts,
      followUpsDue,
      totals: {
        customers: Number(s.total_customers || 0),
        quotations: Number(s.total_quotations || 0),
        activeJobs: Number(s.active_jobs || 0),
        revenueReceived: Number(s.revenue_received || 0),
        pendingBalance: Number(s.pending_balance || 0),
      },
    });
  })
);

module.exports = router;
