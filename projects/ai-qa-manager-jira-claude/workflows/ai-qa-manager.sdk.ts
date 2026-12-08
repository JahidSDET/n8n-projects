import { workflow, node, trigger, sticky, newCredential, ifElse, switchCase, languageModel, outputParser, expr } from '@n8n/workflow-sdk';

const dailyTrigger = trigger({
  type: 'n8n-nodes-base.scheduleTrigger',
  version: 1.4,
  config: {
    name: 'Daily 9 AM Trigger',
    parameters: { rule: { interval: [{ field: 'days', daysInterval: 1, triggerAtHour: 9, triggerAtMinute: 0 }] } },
    position: [0, 300]
  },
  output: [{ timestamp: '2026-12-09T09:00:00.000-05:00' }]
});

const settings = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'Workflow Settings',
    parameters: {
      mode: 'manual',
      includeOtherFields: false,
      assignments: {
        assignments: [
          { id: 'cfg-project', name: 'jiraProjectKey', value: 'YOUR_PROJECT_KEY', type: 'string' },
          { id: 'cfg-site', name: 'jiraBaseUrl', value: 'https://YOUR_DOMAIN.atlassian.net', type: 'string' },
          { id: 'cfg-team', name: 'teamEmail', value: 'team@example.com', type: 'string' },
          { id: 'cfg-manager', name: 'managerEmail', value: 'manager@example.com', type: 'string' }
        ]
      }
    },
    position: [220, 300]
  },
  output: [{ jiraProjectKey: 'QA', jiraBaseUrl: 'https://example.atlassian.net', teamEmail: 'team@example.com', managerEmail: 'manager@example.com' }]
});

const getBugs = node({
  type: 'n8n-nodes-base.jira',
  version: 1,
  config: {
    name: 'Get Open Jira Bugs',
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
    alwaysOutputData: true,
    parameters: {
      resource: 'issue',
      operation: 'getAll',
      jiraVersion: 'cloud',
      returnAll: true,
      options: {
        jql: expr('project = {{ $json.jiraProjectKey }} AND issuetype = Bug AND status NOT IN (Done, Closed, Resolved) ORDER BY updated DESC'),
        fields: 'summary,status,priority,assignee,labels,created,updated'
      }
    },
    credentials: { jiraSoftwareCloudApi: newCredential('Jira Cloud account') },
    position: [440, 300]
  },
  output: [{ id: '10001', key: 'QA-101', fields: { summary: 'Login fails with valid credentials', status: { name: 'Open' }, priority: { name: 'Highest' }, assignee: { displayName: 'Alex Doe' }, labels: ['login'], created: '2026-12-07T10:00:00.000+0000', updated: '2026-12-08T10:00:00.000+0000' } }]
});

const buildBugList = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Build Bug List',
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: "const cfg = $('Workflow Settings').first().json;\nconst base = String(cfg.jiraBaseUrl || '').replace(/\\/$/, '');\n\nconst bugs = $input.all()\n  .map(item => item.json)\n  .filter(data => data && data.key)\n  .map(data => {\n    const f = data.fields || {};\n    return {\n      key: data.key,\n      summary: f.summary || 'No summary',\n      status: f.status?.name || '',\n      priority: f.priority?.name || '',\n      assignee: f.assignee?.displayName || 'Unassigned',\n      labels: f.labels || [],\n      created: f.created || '',\n      updated: f.updated || '',\n      url: `${base}/browse/${data.key}`\n    };\n  });\n\nreturn [{ json: { bugCount: bugs.length, bugs } }];"
    },
    position: [660, 300]
  },
  output: [{ bugCount: 1, bugs: [{ key: 'QA-101', summary: 'Login fails with valid credentials', status: 'Open', priority: 'Highest', assignee: 'Alex Doe', labels: ['login'], created: '2026-12-07T10:00:00.000+0000', updated: '2026-12-08T10:00:00.000+0000', url: 'https://example.atlassian.net/browse/QA-101' }] }]
});

const anyBugs = ifElse({
  version: 2.2,
  config: {
    name: 'Any Bugs Found?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.bugCount }}'), operator: { type: 'number', operation: 'gt' }, rightValue: 0 }],
        combinator: 'and'
      }
    },
    position: [880, 300]
  },
  output: [{ bugCount: 1 }]
});

const claudeModel = languageModel({
  type: '@n8n/n8n-nodes-langchain.lmChatAnthropic',
  version: 1.6,
  config: {
    name: 'Claude Sonnet',
    parameters: {
      model: { __rl: true, mode: 'id', value: 'claude-sonnet-5-5' },
      options: { maxTokensToSample: 8000 }
    },
    credentials: { anthropicApi: newCredential('Anthropic account') },
    position: [1060, 520]
  }
});

const decisionParser = outputParser({
  type: '@n8n/n8n-nodes-langchain.outputParserStructured',
  version: 1.3,
  config: {
    name: 'QA Decision Format',
    parameters: {
      schemaType: 'manual',
      inputSchema: '{\n  "type": "object",\n  "properties": {\n    "overallRisk": { "type": "string", "enum": ["Critical", "High", "Medium", "Low"] },\n    "recommendedAction": { "type": "string", "enum": ["urgent_alert", "manager_email", "daily_report", "all_clear"] },\n    "summary": { "type": "string", "description": "Short executive summary" },\n    "topRisks": { "type": "array", "items": { "type": "string" } },\n    "reasoning": { "type": "string", "description": "Why this action was chosen" },\n    "htmlReport": { "type": "string", "description": "HTML fragment (no html/body tags) with a table of the bugs and key risks" }\n  },\n  "required": ["overallRisk", "recommendedAction", "summary", "topRisks", "reasoning", "htmlReport"]\n}'
    },
    position: [1240, 520]
  }
});

const analyzeBugs = node({
  type: '@n8n/n8n-nodes-langchain.chainLlm',
  version: 1.9,
  config: {
    name: 'Claude - Analyze and Decide',
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
    parameters: {
      promptType: 'define',
      hasOutputParser: true,
      text: expr('Analyze these {{ $json.bugCount }} open Jira bugs and decide the next action.\n\nBug data:\n{{ JSON.stringify($json.bugs, null, 2) }}'),
      messages: {
        messageValues: [
          {
            type: 'SystemMessagePromptTemplate',
            message: 'You are an AI QA Manager reviewing daily Jira defect health.\n\nDecide the risk level and the next action using these rules, checked in order:\n- If any bug is a blocker, or concerns production, payments, login/authentication, security, or data loss: recommendedAction = urgent_alert and overallRisk = Critical.\n- Else if two or more bugs have High or Highest priority: recommendedAction = manager_email and overallRisk = High.\n- Else if there are normal bugs: recommendedAction = daily_report and overallRisk = Medium or Low.\n- If no bug is meaningful (duplicates, trivial cosmetic issues only): recommendedAction = all_clear and overallRisk = Low.\n\nWrite htmlReport as a clean HTML fragment (no <html> or <body> tags) with inline styles: a short intro, a table of the bugs (key as a link to its url, summary, priority, status, assignee), and a list of the top risks. Keep summary to 2-3 sentences.'
          }
        ]
      }
    },
    subnodes: { model: claudeModel, outputParser: decisionParser },
    position: [1100, 200]
  },
  output: [{ output: { overallRisk: 'Critical', recommendedAction: 'urgent_alert', summary: 'A login bug blocks users.', topRisks: ['Login failure'], reasoning: 'Login issue present.', htmlReport: '<p>Report</p>' } }]
});

const routeByAction = switchCase({
  version: 3.2,
  config: {
    name: 'Route by AI Decision',
    parameters: {
      rules: {
        values: [
          { outputKey: 'urgent_alert', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.output.recommendedAction }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'urgent_alert' }], combinator: 'and' } },
          { outputKey: 'manager_email', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.output.recommendedAction }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'manager_email' }], combinator: 'and' } },
          { outputKey: 'daily_report', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.output.recommendedAction }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'daily_report' }], combinator: 'and' } },
          { outputKey: 'all_clear', conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, conditions: [{ leftValue: expr('{{ $json.output.recommendedAction }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'all_clear' }], combinator: 'and' } }
        ]
      },
      options: { fallbackOutput: 'extra', renameFallbackOutput: 'Unrecognized' }
    },
    position: [1460, 200]
  },
  output: [{ output: { recommendedAction: 'urgent_alert' } }]
});

const prepUrgent = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'Urgent Alert Email',
    parameters: {
      mode: 'manual',
      includeOtherFields: true,
      assignments: {
        assignments: [
          { id: 'u-subject', name: 'subject', value: '🚨 Critical Jira Defect Alert - Immediate Attention Required', type: 'string' },
          { id: 'u-to', name: 'sendTo', value: expr("{{ $('Workflow Settings').first().json.teamEmail }}, {{ $('Workflow Settings').first().json.managerEmail }}"), type: 'string' }
        ]
      }
    },
    position: [1720, 0]
  },
  output: [{ subject: '🚨 Critical Jira Defect Alert', sendTo: 'team@example.com, manager@example.com', output: { recommendedAction: 'urgent_alert' } }]
});

const prepManager = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'Manager Summary Email',
    parameters: {
      mode: 'manual',
      includeOtherFields: true,
      assignments: {
        assignments: [
          { id: 'm-subject', name: 'subject', value: '⚠️ High Risk Jira Defect Summary', type: 'string' },
          { id: 'm-to', name: 'sendTo', value: expr("{{ $('Workflow Settings').first().json.managerEmail }}"), type: 'string' }
        ]
      }
    },
    position: [1720, 160]
  },
  output: [{ subject: '⚠️ High Risk Jira Defect Summary', sendTo: 'manager@example.com', output: { recommendedAction: 'manager_email' } }]
});

const prepDaily = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'Daily Report Email',
    parameters: {
      mode: 'manual',
      includeOtherFields: true,
      assignments: {
        assignments: [
          { id: 'd-subject', name: 'subject', value: 'Daily Jira Defect Status Report', type: 'string' },
          { id: 'd-to', name: 'sendTo', value: expr("{{ $('Workflow Settings').first().json.teamEmail }}"), type: 'string' }
        ]
      }
    },
    position: [1720, 320]
  },
  output: [{ subject: 'Daily Jira Defect Status Report', sendTo: 'team@example.com', output: { recommendedAction: 'daily_report' } }]
});

const prepClear = node({
  type: 'n8n-nodes-base.set',
  version: 3.4,
  config: {
    name: 'All Clear Email',
    parameters: {
      mode: 'manual',
      includeOtherFields: true,
      assignments: {
        assignments: [
          { id: 'c-subject', name: 'subject', value: '✅ Daily Jira Report - All Clear', type: 'string' },
          { id: 'c-to', name: 'sendTo', value: expr("{{ $('Workflow Settings').first().json.teamEmail }}"), type: 'string' }
        ]
      }
    },
    position: [1720, 480]
  },
  output: [{ subject: '✅ Daily Jira Report - All Clear', sendTo: 'team@example.com', output: { recommendedAction: 'all_clear' } }]
});

const buildEmail = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Build HTML Email',
    parameters: {
      mode: 'runOnceForEachItem',
      language: 'javaScript',
      jsCode: "const d = $json.output || {};\nconst action = d.recommendedAction || 'daily_report';\nconst risks = (d.topRisks || []).map(r => `<li>${r}</li>`).join('');\n\nconst body = action === 'all_clear'\n  ? `<p>No critical or high-risk Jira defects were found today.</p>`\n  : `<p><b>Risk Level:</b> ${d.overallRisk || 'Unknown'}</p>\n     <p><b>Summary:</b> ${d.summary || ''}</p>\n     ${risks ? `<p><b>Top Risks:</b></p><ul>${risks}</ul>` : ''}\n     <hr>\n     ${d.htmlReport || ''}`;\n\nconst html = `<html><body style=\"font-family: Arial, sans-serif;\">\n  <h2>${$json.subject}</h2>\n  <p>Hi Team,</p>\n  ${body}\n  <br>\n  <p style=\"color: gray;\">Generated automatically using n8n + Jira + Claude</p>\n  <p>Regards,<br>AI QA Manager</p>\n</body></html>`;\n\nreturn { json: { sendTo: $json.sendTo, subject: $json.subject, html } };"
    },
    position: [1980, 240]
  },
  output: [{ sendTo: 'team@example.com', subject: 'Daily Jira Defect Status Report', html: '<html><body>Report</body></html>' }]
});

const sendReport = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Send Report Email',
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: expr('{{ $json.sendTo }}'),
      subject: expr('{{ $json.subject }}'),
      emailType: 'html',
      message: expr('{{ $json.html }}'),
      options: { appendAttribution: false }
    },
    credentials: { gmailOAuth2: newCredential('Gmail account') },
    position: [2200, 240]
  },
  output: [{ id: 'msg-1', threadId: 'thr-1', labelIds: ['SENT'] }]
});

const sendNoBugs = node({
  type: 'n8n-nodes-base.gmail',
  version: 2.2,
  config: {
    name: 'Send No Open Bugs Email',
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: expr("{{ $('Workflow Settings').first().json.teamEmail }}"),
      subject: 'Daily Jira Report - No Open Bugs',
      emailType: 'html',
      message: 'Hi Team,<br><br>No open bugs were found in Jira today.<br><br>Regards,<br>AI QA Manager',
      options: { appendAttribution: false }
    },
    credentials: { gmailOAuth2: newCredential('Gmail account') },
    position: [1100, 460]
  },
  output: [{ id: 'msg-2', threadId: 'thr-2', labelIds: ['SENT'] }]
});

const setupNote = sticky('## Setup before first run\n1. Open **Workflow Settings** and replace YOUR_PROJECT_KEY, the Jira site URL and the two email addresses.\n2. Add credentials: **Jira Software Cloud API** (site URL, email, API token), **Anthropic** (API key), **Gmail OAuth2**.\n3. Pick each credential in the Jira, Claude and Gmail nodes.\n4. Run once manually, then activate.', [settings], { color: 4, position: [140, -40], width: 420, height: 300 });

export default workflow('ai-qa-manager', 'AI QA Manager - Jira Defect Intelligence (Claude)', {
  settings: { timezone: 'America/New_York' }
})
  .add(dailyTrigger)
  .to(settings)
  .to(getBugs)
  .to(buildBugList)
  .to(anyBugs
    .onTrue(analyzeBugs.to(routeByAction
      .onCase(0, prepUrgent.to(buildEmail))
      .onCase(1, prepManager.to(buildEmail))
      .onCase(2, prepDaily.to(buildEmail))
      .onCase(3, prepClear.to(buildEmail))
      .onCase(4, prepDaily)))
    .onFalse(sendNoBugs))
  .add(buildEmail)
  .to(sendReport)
  .add(setupNote)
  .group('Fetch Jira Bugs', [settings, getBugs, buildBugList, anyBugs])
  .group('AI Risk Decision', [analyzeBugs, claudeModel, decisionParser, routeByAction])
  .group('Send Report', [buildEmail, sendReport]);
