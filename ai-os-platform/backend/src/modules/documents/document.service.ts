/**
 * Document Intelligence Service
 * 
 * Handles document creation, templating, AI drafting,
 * approval workflows, and multi-format export.
 */

import Handlebars from 'handlebars';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { config } from '@config/index';
import { logger } from '@shared/logger';
import { addJob, QUEUE_NAMES } from '@shared/queue/bullmq';
import { generateResponse } from '@modules/ai/llm.service';
import { uploadToStorage } from '@shared/storage/s3.service';
import type {
  Document as DocumentEntity,
  DocumentTemplate,
  TemplateVariable,
  DocumentApproval,
} from '@types/index';

// Register Handlebars helpers
Handlebars.registerHelper('formatDate', (date: string, format: string) => {
  return new Date(date).toLocaleDateString();
});

Handlebars.registerHelper('uppercase', (str: string) => str?.toUpperCase());
Handlebars.registerHelper('lowercase', (str: string) => str?.toLowerCase());

// ============================================
// TEMPLATE MANAGEMENT
// ============================================

/**
 * Get document template by slug
 */
export const getTemplate = async (
  tenantId: string,
  slug: string
): Promise<DocumentTemplate | null> => {
  const builtInTemplates = getBuiltInTemplates(tenantId);
  return builtInTemplates.find((t) => t.slug === slug) || null;
};

/**
 * List available templates
 */
export const listTemplates = async (
  tenantId: string,
  options?: { category?: string }
): Promise<DocumentTemplate[]> => {
  const templates = getBuiltInTemplates(tenantId);
  
  if (options?.category) {
    return templates.filter((t) => t.category === options.category);
  }
  
  return templates;
};

/**
 * Create custom template
 */
export const createTemplate = async (
  tenantId: string,
  createdBy: string,
  template: Omit<DocumentTemplate, 'id' | 'tenantId' | 'createdBy' | 'usageCount'>
): Promise<DocumentTemplate> => {
  const newTemplate: DocumentTemplate = {
    id: `template_${Date.now()}`,
    tenantId,
    createdBy,
    ...template,
    usageCount: 0,
  };

  logger.info(`Template created: ${newTemplate.name}`);
  return newTemplate;
};

// ============================================
// DOCUMENT CREATION
// ============================================

/**
 * Create document from template
 */
export const createDocument = async (params: {
  tenantId: string;
  userId: string;
  templateSlug: string;
  variables: Record<string, unknown>;
  title?: string;
}): Promise<DocumentEntity> => {
  const { tenantId, userId, templateSlug, variables, title } = params;

  const template = await getTemplate(tenantId, templateSlug);
  if (!template) {
    throw new Error(`Template not found: ${templateSlug}`);
  }

  const compiled = Handlebars.compile(template.content);
  const content = compiled(variables);

  const document: DocumentEntity = {
    id: `doc_${Date.now()}`,
    tenantId,
    createdBy: userId,
    templateId: template.id,
    title: title || `${template.name} - ${new Date().toLocaleDateString()}`,
    content,
    variables,
    status: 'draft',
    version: 1,
    metadata: {
      templateSlug,
      createdAt: new Date().toISOString(),
    },
  };

  logger.info(`Document created: ${document.title}`);

  return document;
};

/**
 * Create document with AI assistance
 */
export const createDocumentWithAI = async (params: {
  tenantId: string;
  userId: string;
  templateSlug: string;
  prompt: string;
  variables?: Record<string, unknown>;
}): Promise<DocumentEntity> => {
  const { tenantId, userId, templateSlug, prompt, variables = {} } = params;

  const template = await getTemplate(tenantId, templateSlug);

  const aiResponse = await generateResponse({
    messages: [
      {
        role: 'system',
        content: `You are a professional document writer. Create content based on the template and user request.`,
      },
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.7,
    maxTokens: 2000,
  });

  const document: DocumentEntity = {
    id: `doc_${Date.now()}`,
    tenantId,
    createdBy: userId,
    templateId: template?.id,
    title: `${template?.name || 'Document'} - AI Generated`,
    content: aiResponse.content,
    variables: { ...variables, aiPrompt: prompt },
    status: 'draft',
    version: 1,
    metadata: {
      aiGenerated: true,
      templateSlug,
      createdAt: new Date().toISOString(),
    },
  };

  logger.info(`AI document created: ${document.title}`);

  return document;
};

// ============================================
// DOCUMENT EXPORT
// ============================================

/**
 * Export document to PDF
 */
export const exportToPDF = async (
  document: DocumentEntity
): Promise<{ buffer: Buffer; filename: string }> => {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage();
  const { width, height } = page.getSize();

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Add title
  page.drawText(document.title, {
    x: 50,
    y: height - 50,
    size: 20,
    font: boldFont,
    color: rgb(0, 0, 0),
  });

  // Add content
  const lines = document.content.split('\n');
  let y = height - 100;

  for (const line of lines) {
    if (y < 50) {
      const newPage = pdfDoc.addPage();
      y = newPage.getSize().height - 50;
    }

    page.drawText(line.slice(0, 100), {
      x: 50,
      y,
      size: 12,
      font,
      color: rgb(0, 0, 0),
    });

    y -= 20;
  }

  const pdfBytes = await pdfDoc.save();
  const buffer = Buffer.from(pdfBytes);

  return {
    buffer,
    filename: `${document.title.replace(/[^a-z0-9]/gi, '_')}.pdf`,
  };
};

/**
 * Export document to text
 */
export const exportToText = async (
  document: DocumentEntity
): Promise<{ buffer: Buffer; filename: string }> => {
  const content = `${document.title}\n\n${document.content}`;
  const buffer = Buffer.from(content, 'utf-8');

  return {
    buffer,
    filename: `${document.title.replace(/[^a-z0-9]/gi, '_')}.txt`,
  };
};

/**
 * Export and upload document
 */
export const exportAndUpload = async (
  document: DocumentEntity,
  format: 'pdf' | 'txt' = 'pdf'
): Promise<{ url: string; key: string }> => {
  let result: { buffer: Buffer; filename: string };

  if (format === 'pdf') {
    result = await exportToPDF(document);
  } else {
    result = await exportToText(document);
  }

  const key = `documents/${document.tenantId}/${document.id}/${result.filename}`;
  const url = await uploadToStorage(key, result.buffer, {
    contentType: format === 'pdf' ? 'application/pdf' : 'text/plain',
  });

  return { url, key };
};

// ============================================
// APPROVAL WORKFLOW
// ============================================

/**
 * Submit document for approval
 */
export const submitForApproval = async (params: {
  documentId: string;
  approverId: string;
  requestedBy: string;
  notes?: string;
}): Promise<DocumentApproval> => {
  const { documentId, approverId, requestedBy, notes } = params;

  const approval: DocumentApproval = {
    id: `approval_${Date.now()}`,
    documentId,
    approverId,
    requestedBy,
    status: 'pending',
    notes,
    requestedAt: new Date(),
    whatsappNotificationSent: false,
  };

  await addJob(QUEUE_NAMES.NOTIFICATION, 'approval_request', {
    approvalId: approval.id,
    approverId,
    documentId,
  });

  logger.info(`Document ${documentId} submitted for approval`);

  return approval;
};

/**
 * Process approval response
 */
export const processApproval = async (params: {
  approvalId: string;
  status: 'approved' | 'rejected';
  notes?: string;
  respondedBy: string;
}): Promise<void> => {
  const { approvalId, status, notes, respondedBy } = params;

  logger.info(`Approval ${approvalId} ${status}`, { notes, respondedBy });

  if (status === 'approved') {
    await addJob(QUEUE_NAMES.DOCUMENT, 'generate_final', {
      approvalId,
    });
  }
};

// ============================================
// BUILT-IN TEMPLATES
// ============================================

const getBuiltInTemplates = (tenantId: string): DocumentTemplate[] => [
  {
    id: 'template_proposal',
    tenantId,
    createdBy: 'system',
    name: 'Business Proposal',
    slug: 'business_proposal',
    description: 'Professional business proposal template',
    category: 'sales',
    content: `# {{clientName}} - Business Proposal

**Date:** {{date}}
**Prepared by:** {{preparedBy}}

## Executive Summary

{{executiveSummary}}

## Scope of Work

{{scopeOfWork}}

## Timeline

{{timeline}}

## Investment

{{pricing}}

## Terms & Conditions

{{terms}}

---

**Accepted by:** ___________________

**Date:** ___________________`,
    variables: [
      { name: 'clientName', type: 'text', label: 'Client Name', required: true },
      { name: 'date', type: 'date', label: 'Date', required: true },
      { name: 'preparedBy', type: 'user', label: 'Prepared By', required: true },
      { name: 'executiveSummary', type: 'text', label: 'Executive Summary', required: true },
      { name: 'scopeOfWork', type: 'text', label: 'Scope of Work', required: true },
      { name: 'timeline', type: 'text', label: 'Timeline', required: true },
      { name: 'pricing', type: 'text', label: 'Pricing', required: true },
      { name: 'terms', type: 'text', label: 'Terms & Conditions', required: false },
    ],
    defaultValues: {
      date: new Date().toISOString().split('T')[0],
    },
    formatConfig: {
      defaultFormat: 'pdf',
      allowEdit: true,
    },
    isSystem: true,
    isActive: true,
    usageCount: 0,
  },
  {
    id: 'template_invoice',
    tenantId,
    createdBy: 'system',
    name: 'Invoice',
    slug: 'invoice',
    description: 'Professional invoice template',
    category: 'finance',
    content: `# INVOICE

**Invoice #:** {{invoiceNumber}}
**Date:** {{date}}
**Due Date:** {{dueDate}}

## Bill To

{{clientName}}
{{clientAddress}}

## Items

{{#each items}}
- {{description}}: {{quantity}} x {{unitPrice}} = {{total}}
{{/each}}

## Total

**Subtotal:** {{subtotal}}
**Tax:** {{tax}}
**Total:** {{total}}

## Payment Terms

{{paymentTerms}}`,
    variables: [
      { name: 'invoiceNumber', type: 'text', label: 'Invoice Number', required: true },
      { name: 'date', type: 'date', label: 'Date', required: true },
      { name: 'dueDate', type: 'date', label: 'Due Date', required: true },
      { name: 'clientName', type: 'text', label: 'Client Name', required: true },
      { name: 'clientAddress', type: 'text', label: 'Client Address', required: false },
      { name: 'items', type: 'text', label: 'Items', required: true },
      { name: 'subtotal', type: 'text', label: 'Subtotal', required: true },
      { name: 'tax', type: 'text', label: 'Tax', required: false },
      { name: 'total', type: 'text', label: 'Total', required: true },
      { name: 'paymentTerms', type: 'text', label: 'Payment Terms', required: false },
    ],
    defaultValues: {},
    formatConfig: {
      defaultFormat: 'pdf',
      allowEdit: true,
    },
    isSystem: true,
    isActive: true,
    usageCount: 0,
  },
  {
    id: 'template_meeting_minutes',
    tenantId,
    createdBy: 'system',
    name: 'Meeting Minutes',
    slug: 'meeting_minutes',
    description: 'Meeting minutes template',
    category: 'operations',
    content: `# Meeting Minutes

**Date:** {{date}}
**Time:** {{startTime}} - {{endTime}}
**Location:** {{location}}
**Attendees:** {{attendees}}

## Agenda

{{agenda}}

## Discussion

{{discussion}}

## Action Items

{{actionItems}}

## Next Meeting

{{nextMeeting}}`,
    variables: [
      { name: 'date', type: 'date', label: 'Date', required: true },
      { name: 'startTime', type: 'text', label: 'Start Time', required: true },
      { name: 'endTime', type: 'text', label: 'End Time', required: true },
      { name: 'location', type: 'text', label: 'Location', required: false },
      { name: 'attendees', type: 'text', label: 'Attendees', required: true },
      { name: 'agenda', type: 'text', label: 'Agenda', required: true },
      { name: 'discussion', type: 'text', label: 'Discussion', required: true },
      { name: 'actionItems', type: 'text', label: 'Action Items', required: true },
      { name: 'nextMeeting', type: 'text', label: 'Next Meeting', required: false },
    ],
    defaultValues: {},
    formatConfig: {
      defaultFormat: 'pdf',
      allowEdit: true,
    },
    isSystem: true,
    isActive: true,
    usageCount: 0,
  },
];
