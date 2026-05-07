import { prisma } from '@/lib/db';
import { requireCapability } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { StatusPill } from '@/components/ui/status-pill';

export default async function LoanProductsPage() {
  await requireCapability('MANAGE_PRODUCTS');
  const products = await prisma.loanProduct.findMany({ orderBy: { code: 'asc' } });
  return (
    <>
      <PageHeader
        title="Loan Products"
        description="Configure FOIR/LTV thresholds, required documents, and questionnaire mapping."
        actions={<Link href="/admin/loan-products/new" className="btn btn-primary">New Product</Link>}
      />
      <div className="table-wrap">
        <table className="table-base">
          <thead><tr><th>Code</th><th>Name</th><th>FOIR Max</th><th>LTV Max</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td className="font-medium">{p.code}</td>
                <td>{p.name}</td>
                <td>{p.foirMaxPercent}%</td>
                <td>{p.ltvMaxPercent}%</td>
                <td>{p.isActive ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="neutral">Inactive</StatusPill>}</td>
                <td><Link href={`/admin/loan-products/${p.id}`} className="text-brand text-sm hover:underline">Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
