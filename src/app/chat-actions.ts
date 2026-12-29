'use server';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { refresh, revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import * as chat from '@/lib/chat/service';
import { replyToChat, retryReply } from '@/lib/chat/reply';
import type { FindingStatus } from '@/lib/runner';

async function ctx() {
  const s = await getSession();
  return { db: s.db, personaId: s.personaId, day: s.day };
}

/** Open a Home task. Redirects to its chat, or returns a note when the task isn't part of the sample story. */
export async function openTaskAction(taskId: string) {
  const { db, personaId, day } = await ctx();
  const id = await chat.openTask(db, personaId, day, taskId);
  if (!id) return 'Not part of the sample story. The Northbridge and Halden statements and the corporate action run end to end.';
  revalidatePath('/', 'layout'); // the sidebar's recent chats
  redirect(`/chat/${id}`);
}

export async function startChatAction(input: chat.ChatInput) {
  const { db, personaId, day } = await ctx();
  const id = await chat.startChat(db, personaId, day, input);
  revalidatePath('/', 'layout');
  redirect(`/chat/${id}`);
}

export async function sendAction(chatId: string, input: chat.ChatInput) {
  const { db, personaId, day } = await ctx();
  await chat.sendInChat(db, personaId, day, chatId, input);
  refresh();
}

export async function pickInvoiceAction(chatId: string, msgId: number, documentId: string) {
  const { db, personaId, day } = await ctx();
  await chat.pickInvoice(db, personaId, day, chatId, msgId, documentId);
  refresh();
}

export async function submitFormAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await chat.submitForm(db, personaId, chatId, msgId);
  refresh();
}

export async function setStatusAction(chatId: string, msgId: number, check: string, status: FindingStatus) {
  const { db, personaId } = await ctx();
  await chat.setFindingStatus(db, personaId, chatId, msgId, check, status);
  refresh();
}

export async function flagAction(chatId: string, msgId: number, check: string, reason: string) {
  const { db, personaId } = await ctx();
  const note = await chat.flagFinding(db, personaId, chatId, msgId, check, reason);
  refresh();
  return note;
}

export async function pinAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await chat.pinReview(db, personaId, chatId, msgId);
  refresh();
}

export async function acceptAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await chat.acceptReview(db, personaId, chatId, msgId);
  refresh();
}

export async function emailVendorAction(chatId: string) {
  const { db, personaId } = await ctx();
  await chat.emailVendor(db, personaId, chatId);
  refresh();
}

export async function wrapChoiceAction(chatId: string, msgId: number, index: number, choice: 'once' | 'skip' | 'context' | 'required') {
  const { db, personaId } = await ctx();
  await chat.wrapChoice(db, personaId, chatId, msgId, index, choice);
  refresh();
}

export async function acceptCannedAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await chat.acceptCanned(db, personaId, chatId, msgId);
  refresh();
}

export async function cannedNextAction(chatId: string, key: string) {
  const { db, personaId } = await ctx();
  await chat.cannedNext(db, personaId, chatId, key);
  refresh();
}


/** Ask again after a reply failed. The chat then streams a fresh answer. */
export async function retryReplyAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await retryReply(db, personaId, chatId, msgId);
  refresh();
}

/** Answer the last message if it's waiting for the model. The chat page calls this after the message shows. */
export async function replyAction(chatId: string) {
  const { db, personaId } = await ctx();
  await replyToChat(db, personaId, chatId, { defer: (f) => after(f) });
  refresh();
}

export async function updateSkillAction(chatId: string, msgId: number, index: number) {
  const { db, personaId, day } = await ctx();
  await chat.updateSkillFromWrap(db, personaId, day, chatId, msgId, index);
  refresh();
}

export async function undoSkillAction(chatId: string, msgId: number) {
  const { db, personaId } = await ctx();
  await chat.undoSkillFromChat(db, personaId, chatId, msgId);
  refresh();
}

export async function forkAction(chatId: string, msgId: number) {
  const { db, personaId, day } = await ctx();
  await chat.forkCreditNote(db, personaId, day, chatId, msgId);
  refresh();
}

export async function checkCreditNoteAction(chatId: string) {
  const { db, personaId, day } = await ctx();
  await chat.checkCreditNote(db, personaId, day, chatId);
  refresh();
}

export async function feedbackAction(chatId: string, msgId: number, answer: 'yes' | 'partly' | 'no', reasons: string[]) {
  const { db, personaId } = await ctx();
  await chat.submitFeedback(db, personaId, chatId, msgId, answer, reasons);
  refresh();
}

export async function lanternAction(chatId: string, msgId: number, action: 'query' | 'rule' | 'ask' | 'close' | 'helpful' | 'not_helpful') {
  const { db, personaId } = await ctx();
  await chat.lanternAct(db, personaId, chatId, msgId, action);
  refresh();
}

export async function openLanternAction(chatId: string) {
  const { db, personaId } = await ctx();
  await chat.askLantern(db, personaId, chatId, null);
  refresh();
}
