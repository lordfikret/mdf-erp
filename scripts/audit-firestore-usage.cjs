// Read-only Cloud Monitoring/IAM audit. Never downloads production documents.
const fs = require('node:fs');
const path = require('node:path');
const { google } = require('googleapis');
const PROJECT = 'retim-takip';
const EMAIL = 'fikret.imurge@medefence.net';
async function main() {
  const cli = require(path.join(process.env.MEDEF_FIREBASE_TOOLS_ROOT, 'lib/auth.js'));
  const account = cli.getAllAccounts().find(item => item.user.email === EMAIL);
  if (!account) throw new Error('Onaylı yönetici oturumu gerekli.');
  const token = await cli.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const auth = new google.auth.OAuth2(); auth.setCredentials({ access_token: token.access_token });
  const output = { project: PROJECT, observedAt: new Date().toISOString(), metrics: {}, errors: {} };
  const attempt = async (label, fn) => { try { output[label] = await fn(); } catch (error) { output.errors[label] = { code: error.response?.status || error.code, message: error.response?.data?.error?.message || 'İstek başarısız.' }; } };
  await attempt('notificationServiceRoles', async () => {
    const { data } = await google.cloudresourcemanager({ version: 'v1', auth }).projects.getIamPolicy({ resource: PROJECT, requestBody: { options: { requestedPolicyVersion: 3 } } });
    return (data.bindings || []).filter(item => item.members?.includes('serviceAccount:medef-drive@retim-takip.iam.gserviceaccount.com')).map(({ role, condition }) => ({ role, condition }));
  });
  await attempt('backend', async () => {
    const { data } = await auth.request({ url: `https://firebaseapphosting.googleapis.com/v1beta/projects/${PROJECT}/locations/us-central1/backends/studio` });
    return { name: data.name, serviceAccount: data.serviceAccount, uri: data.uri, managedResources: data.managedResources };
  });
  await attempt('firestoreDataAccessLogSummary', async () => {
    const since = new Date(Date.now() - 86400000).toISOString();
    const { data } = await google.logging({ version: 'v2', auth }).entries.list({ requestBody: { resourceNames: [`projects/${PROJECT}`], filter: `protoPayload.serviceName="firestore.googleapis.com" AND logName="projects/${PROJECT}/logs/cloudaudit.googleapis.com%2Fdata_access" AND timestamp>="${since}"`, pageSize: 100, orderBy: 'timestamp desc' } });
    // Never persist document names, payloads or user identities from log entries.
    const methods = {};
    for (const entry of data.entries || []) { const method = entry.protoPayload?.methodName || 'unknown'; methods[method] = (methods[method] || 0) + 1; }
    return { since, sampleSize: data.entries?.length || 0, moreAvailable: !!data.nextPageToken, methods };
  });
  const monitoring = google.monitoring({ version: 'v3', auth });
  const end = new Date(), start = new Date(end.getTime() - 14 * 86400000);
  output.interval = { start: start.toISOString(), end: end.toISOString(), alignment: '3600s; UTC hours (convert to Asia/Famagusta)' };
  const metrics = ['document/read_count', 'document/write_count', 'document/delete_count', 'network/snapshot_listeners', 'network/active_connections', 'api/request_count'];
  for (const suffix of metrics) {
    await attempt('metric_' + suffix, async () => {
      let pageToken, series = [];
      for (let page = 0; page < 10; page++) {
        const { data } = await monitoring.projects.timeSeries.list({ name: `projects/${PROJECT}`, filter: `metric.type="firestore.googleapis.com/${suffix}"`, 'interval.startTime': start.toISOString(), 'interval.endTime': end.toISOString(), 'aggregation.alignmentPeriod': '3600s', 'aggregation.perSeriesAligner': suffix.startsWith('network/') ? 'ALIGN_MEAN' : 'ALIGN_SUM', view: 'FULL', pageSize: 1000, pageToken });
        series.push(...(data.timeSeries || [])); pageToken = data.nextPageToken;
        if (!pageToken) break;
      }
      return { series, truncated: !!pageToken };
    });
  }
  const target = process.argv[2];
  if (target) { fs.writeFileSync(target, JSON.stringify(output, null, 2), { mode: 0o600, flag: 'wx' }); console.log('Salt-okunur denetim kaydedildi: ' + target); }
  console.log(JSON.stringify({ project: PROJECT, roles: output.notificationServiceRoles, backend: output.backend, metrics: Object.fromEntries(metrics.map(suffix => { const result = output['metric_' + suffix]; return [suffix, result ? { series: result.series.length, points: result.series.reduce((sum, row) => sum + (row.points?.length || 0), 0), labels: result.series.slice(0, 5).map(row => ({ metric: row.metric, resource: row.resource })), truncated: result.truncated } : null]; })), errors: output.errors }, null, 2));
}
main().catch(error => { console.error('Denetim başarısız:', error.response?.status || error.code || '', error.response?.data?.error?.message || 'Kimlik doğrulama/bağlantı hatası.'); process.exitCode = 1; });
