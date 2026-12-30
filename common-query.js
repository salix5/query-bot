import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Collection, MessageFlags } from 'discord.js';
import { fetch_card_text } from './ygo-fetch.js';
import { get_pack_name, official_name, print_md_link } from './ygo-json-loader.js';
import { get_card, get_request_locale, get_seventh_xyz, print_card } from './ygo-query.js';
import { print_db_link, print_qa_link } from './ygo-utility.js';
import { choice_table } from './autocomplete.js';

const reply_text = {
	'zh-tw': {
		none: '沒有符合條件的卡片。',
	},
	'ja': {
		none: '該当データがありません。',
	},
	'ko': {
		none: '검색과 일치하는 카드가 없습니다.',
	},
	'en': {
		none: 'No cards were found.',
	},
};
const search_count = new Collection();

export { reply_text, search_count };

/**
 * Create the reply of `card` in region `locale`.
 * @param {import('./ygo-query.js').Card} card 
 * @param {string} locale 
 * @returns
 */
export function create_reply(card, locale) {
	const msg = {};
	msg.content = print_card(card, locale);
	msg.components = [];
	const pack_name = get_pack_name(card.id);
	const request_locale = get_request_locale(card, locale);
	const seventh_list = get_seventh_xyz(card);
	if (card.cid) {
		const db_text = request_locale === 'en' ? 'DB (TCG)' : 'DB';
		const row_db = new ActionRowBuilder();
		const button1 = new ButtonBuilder()
			.setStyle(ButtonStyle.Link)
			.setURL(print_db_link(card.cid, request_locale))
			.setLabel(db_text);
		row_db.addComponents(button1);
		if (request_locale === 'ja') {
			const button2 = new ButtonBuilder()
				.setStyle(ButtonStyle.Link)
				.setLabel('Q&A')
				.setURL(print_qa_link(card.cid));
			row_db.addComponents(button2);
		}
		if (card.data.md_rarity) {
			const button = new ButtonBuilder()
				.setStyle(ButtonStyle.Link)
				.setLabel('MD')
				.setURL(`${print_md_link(card.cid)}#Other_languages`);
			row_db.addComponents(button);
		}
		if (seventh_list.length) {
			const button = new ButtonBuilder()
				.setStyle(ButtonStyle.Primary)
				.setLabel('七皇')
				.setCustomId(`${request_locale},${card.id}`);
			row_db.addComponents(button);
		}
		msg.components.push(row_db);
	}
	else if (pack_name) {
		const card_locale = (card.data.ot === 2) ? 'EN' : 'JP';
		const pack_index = (card.id % 1000).toString().padStart(3, '0');
		const card_number = `${pack_name}-${card_locale}${pack_index}`;
		const row1 = new ActionRowBuilder();
		const button1 = new ButtonBuilder()
			.setStyle(ButtonStyle.Link)
			.setURL(`https://yugipedia.com/wiki/${card_number}`)
			.setLabel(card_number);
		row1.addComponents(button1);
		if (seventh_list.length) {
			const button_seventh = new ButtonBuilder()
				.setStyle(ButtonStyle.Primary)
				.setLabel('七皇')
				.setCustomId(`${request_locale},${card.id}`);
			row1.addComponents(button_seventh);
		}
		msg.components.push(row1);
	}
	return msg;
}

/**
 * The handler of query slash command.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction 
 * @param {string} input_locale 
 * @param {string} output_locale 
 */
export async function query_command(interaction, input_locale, output_locale) {
	const input = interaction.options.getString('input');
	if (!input || !choice_table[input_locale]?.has(input)) {
		await interaction.reply(reply_text[output_locale].none);
		return;
	}
	const id = choice_table[input_locale].get(input);
	const card = get_card(id);
	if (!card) {
		console.error('invalid card id', id);
		await interaction.reply(reply_text[output_locale].none);
		return;
	}
	search_count.set(card.id, (search_count.get(card.id) ?? 0) + 1);
	if (output_locale === 'zh-tw') {
		await interaction.reply(create_reply(card, output_locale));
	}
	else if (output_locale === 'ja') {
		await interaction.deferReply();
		const msg = create_reply(card, output_locale);
		const card_text = await fetch_card_text(card.cid);
		msg.content += card_text;
		await interaction.editReply(msg);
	}
	else {
		await interaction.deferReply();
		await interaction.editReply(create_reply(card, output_locale));
	}
}

/**
 * Seventh button handler
 * @param {import('discord.js').ButtonInteraction} interaction 
 */
export async function seventh_handler(interaction) {
	const msg = {
		flags: MessageFlags.Ephemeral
	};
	const re_number = /\w?No.10[1-7]/;
	const sections = interaction.customId.split(',');
	const [request_locale, id] = sections;
	const card = get_card(id);
	if (sections.length !== 2 || !official_name[request_locale] || !card) {
		console.error('invalid customId', interaction.customId);
		msg.content = 'invalid button';
		await interaction.reply(msg);
		return;
	}
	const seventh_list = get_seventh_xyz(card);
	const row_seventh = new ActionRowBuilder();
	for (const seventh of seventh_list) {
		const match = seventh.text.tw_name.match(re_number);
		const label = match ? match[0] : 'No.10X';
		const button1 = new ButtonBuilder()
			.setStyle(ButtonStyle.Link)
			.setLabel(label)
			.setURL(print_db_link(seventh.cid, request_locale));
		row_seventh.addComponents(button1);
	}
	msg.content = '時空の七皇\nSeventh Tachyon\nRelated cards: ';
	msg.components = [];
	msg.components.push(row_seventh);
	await interaction.reply(msg);
}
