'use strict';

function installLeaderboardVisibility(app, { db, auth, ownerOnly, audit }) {
  const read = db.prepare("SELECT value FROM site_settings WHERE key='leaderboard_visible'");
  const write = db.prepare(`
    INSERT INTO site_settings(key,value,updated_at)
    VALUES('leaderboard_visible',?,CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP
  `);
  const isVisible = () => read.get()?.value !== '0';
  const send = (res, visible) => res.set('Cache-Control', 'no-store').json({ visible });

  app.get('/api/leaderboard-visibility', (_req, res) => send(res, isVisible()));
  app.put('/api/owner/leaderboard-visibility', auth, ownerOnly, (req, res) => {
    const visible = req.body?.visible;
    if (typeof visible !== 'boolean') return res.status(400).json({ error: 'visible must be boolean' });
    write.run(visible ? '1' : '0');
    audit(req, 'UPDATE', 'leaderboard_visible', 'site', visible ? 'on' : 'off');
    return send(res, visible);
  });

  app.use(['/api/leaderboard', '/api/live-results/leaderboard'], (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.set('Cache-Control', 'no-store');
    if (!isVisible()) return res.json([]);
    return next();
  });
}

module.exports = { installLeaderboardVisibility };
