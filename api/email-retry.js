const { noStore, equal } = require('../lib/server');
const { deliver } = require('../lib/delivery');

module.exports = async (req, res) => {
  noStore(res);
  if (req.method !== 'GET') return res.status(405).json({});
  if (
    !process.env.CRON_SECRET ||
    !equal(req.headers.authorization, 'Bearer ' + process.env.CRON_SECRET)
  )
    return res.status(401).json({});
  try {
    return res.status(200).json(await deliver());
  } catch {
    return res.status(503).json({ message: 'Email processing deferred.' });
  }
};
