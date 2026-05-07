import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import { writeAudit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import { SubmitButton } from '@/components/submit-button';
import { readJSON, writeJSON } from '@/lib/json';

const KEYS = {
  POLICY: 'CREDIT_POLICY',
  STORAGE: 'STORAGE_CONFIG',
};

async function saveSettings(formData: FormData) {
  'use server';
  const session = await requireCapability('MANAGE_SETTINGS');
  const policy = {
    foirMaxPercent: Number(formData.get('foirMaxPercent') || 65),
    crifMin: Number(formData.get('crifMin') || 700),
    crifHighRiskBelow: Number(formData.get('crifHighRiskBelow') || 650),
    odUtilizationMax: Number(formData.get('odUtilizationMax') || 50),
    maxNewAccounts6mo: Number(formData.get('maxNewAccounts6mo') || 2),
    maxInquiries24mo: Number(formData.get('maxInquiries24mo') || 6),
    bandLowMin: Number(formData.get('bandLowMin') || 80),
    bandMediumMin: Number(formData.get('bandMediumMin') || 60),
  };
  const storage = {
    provider: String(formData.get('provider') || 'local'),
    sharepointSite: String(formData.get('sharepointSite') || 'Dhanam Legal Repository'),
    sharepointDrive: String(formData.get('sharepointDrive') || 'Documents'),
    sharepointRoot: String(formData.get('sharepointRoot') || 'Credit'),
  };

  await prisma.setting.upsert({
    where: { scope_scopeId_key: { scope: 'GLOBAL', scopeId: '_', key: KEYS.POLICY } as any },
    create: { scope: 'GLOBAL', scopeId: '_', key: KEYS.POLICY, value: writeJSON(policy)!, updatedBy: session.user.id },
    update: { value: writeJSON(policy)!, updatedBy: session.user.id },
  });
  await prisma.setting.upsert({
    where: { scope_scopeId_key: { scope: 'GLOBAL', scopeId: '_', key: KEYS.STORAGE } as any },
    create: { scope: 'GLOBAL', scopeId: '_', key: KEYS.STORAGE, value: writeJSON(storage)!, updatedBy: session.user.id },
    update: { value: writeJSON(storage)!, updatedBy: session.user.id },
  });
  await writeAudit({
    actorId: session.user.id, actorRole: session.user.role,
    action: 'SETTINGS_UPDATE', entity: 'Setting', message: `Updated credit policy & storage settings`,
  });
  redirect('/settings');
}

export default async function SettingsPage() {
  await requireCapability('MANAGE_SETTINGS');
  const policyRow = await prisma.setting.findFirst({ where: { scope: 'GLOBAL', key: KEYS.POLICY } });
  const storageRow = await prisma.setting.findFirst({ where: { scope: 'GLOBAL', key: KEYS.STORAGE } });
  const policy = readJSON<any>(policyRow?.value as any, {
    foirMaxPercent: 65, crifMin: 700, crifHighRiskBelow: 650,
    odUtilizationMax: 50, maxNewAccounts6mo: 2, maxInquiries24mo: 6,
    bandLowMin: 80, bandMediumMin: 60,
  });
  const storage = readJSON<any>(storageRow?.value as any, {
    provider: 'local', sharepointSite: 'Dhanam Legal Repository', sharepointDrive: 'Documents', sharepointRoot: 'Credit',
  });

  return (
    <>
      <PageHeader title="Settings" description="Credit policy thresholds and document storage." />
      <form action={saveSettings} className="space-y-4 max-w-3xl">
        <div className="card">
          <div className="card-pad border-b border-border font-semibold">Credit Policy</div>
          <div className="card-pad grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="FOIR Max %" name="foirMaxPercent" type="number" defaultValue={policy.foirMaxPercent} />
            <Field label="CRIF Minimum" name="crifMin" type="number" defaultValue={policy.crifMin} />
            <Field label="CRIF High-Risk below" name="crifHighRiskBelow" type="number" defaultValue={policy.crifHighRiskBelow} />
            <Field label="OD Utilization Max %" name="odUtilizationMax" type="number" defaultValue={policy.odUtilizationMax} />
            <Field label="Max new accounts (6 mo)" name="maxNewAccounts6mo" type="number" defaultValue={policy.maxNewAccounts6mo} />
            <Field label="Max inquiries (24 mo)" name="maxInquiries24mo" type="number" defaultValue={policy.maxInquiries24mo} />
            <Field label="Risk band: LOW min" name="bandLowMin" type="number" defaultValue={policy.bandLowMin} />
            <Field label="Risk band: MEDIUM min" name="bandMediumMin" type="number" defaultValue={policy.bandMediumMin} />
          </div>
        </div>

        <div className="card">
          <div className="card-pad border-b border-border font-semibold">Document Storage</div>
          <div className="card-pad grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="hidden" name="provider" value="local" />
            <input type="hidden" name="sharepointSite" value={storage.sharepointSite} />
            <input type="hidden" name="sharepointDrive" value={storage.sharepointDrive} />
            <input type="hidden" name="sharepointRoot" value={storage.sharepointRoot} />
            <div className="sm:col-span-2 text-sm">
              <strong>Provider:</strong> Local disk
              <p className="text-xs text-slate-500 mt-1">
                Files uploaded by field officers and operations staff are stored on this server under{' '}
                <code>./uploads/&#123;Customer Name - BRANCHCODE&#125;/</code>. To migrate to OneDrive/SharePoint later,
                edit <code>src/lib/storage/index.ts</code> and set <code>STORAGE_PROVIDER=sharepoint</code> in <code>.env</code>.
              </p>
            </div>
          </div>
        </div>

        <SubmitButton>Save settings</SubmitButton>
      </form>
    </>
  );
}

function Field({ label, name, type='text', defaultValue }: any) {
  return (
    <div className="space-y-1">
      <label className="label-sm">{label}</label>
      <input className="field" name={name} type={type} defaultValue={defaultValue ?? ''} />
    </div>
  );
}
