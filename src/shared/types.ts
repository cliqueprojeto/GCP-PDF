import type {PrintRaster, PrintRequest} from './print-layout';
import type {Theme} from './themes';
import type {BlankOptions,DeviceDiagnosticReport,DeviceFixResult,PrinterInfo,ScanOptions,ScannerDevice,ScannerCapabilities,ScanPage,ScanSelection} from './scanner';
import type {LanguagePreference,LanguageSettings} from './locale';
/** A page of an open document: page `src` (zero based) of the immutable PDF `base`, plus an extra
 * clockwise rotation. Page structure edits only rewrite these references, so they are instant. */
export interface PageRef {id:string;base:string;src:number;rotate:number}
export interface Point {x:number;y:number}
export interface Rect {x:number;y:number;width:number;height:number}
export type ShapeKind='rect'|'ellipse'|'line'|'arrow'|'dimension'|'polyline'|'polygon'|'cloud'|'check'|'cross';
export type MeasureKind='distance'|'perimeter'|'area';
/** 'sans' | 'serif' | 'mono' (standard PDF faces) or the family name of an installed font. */
export type FontFamily=string;
export type MarkupStyle='highlight'|'underline'|'strike'|'squiggly';
/** Objects drawn over a page. Coordinates are PDF points in the page's unrotated space, measured from
 * the top-left corner of its crop box, so they follow the page when it is rotated or moved. */
export type PageObject={id:string;page:string}&(
 |{kind:'text';x:number;y:number;width:number;height:number;text:string;size:number;color:string;font:FontFamily;bold:boolean;italic:boolean;align:'left'|'center'|'right'|'justify';rotation:number}
 |{kind:'image';x:number;y:number;width:number;height:number;asset:string;rotation:number}
 |{kind:'shape';shape:ShapeKind;x:number;y:number;width:number;height:number;points?:Point[];stroke:string;fill:string|null;strokeWidth:number;opacity:number;measure?:MeasureKind}
 |{kind:'ink';points:Point[];stroke:string;strokeWidth:number;opacity:number}
 |{kind:'note';x:number;y:number;width:number;height:number;text:string;author:string;createdAt:string;color:string;replies?:NoteReply[];/** The commented passage: its words and its line boxes on the page. */quote?:string;anchor?:Rect[]}
 |{kind:'markup';style:MarkupStyle;rects:Rect[];color:string;opacity:number;/** The marked words, as selected. */text?:string}
);
export interface PdfAnnotation {page:string;index:number;subtype:string;author:string;text:string;rect:Rect;/** Line boxes of a text markup (QuadPoints), page top-left points. */quads?:Rect[]}
export type PdfOperation =
 | {type:'delete-annotation';page:string;index:number}
 | {type:'rotate';pages:number[];degrees:number}
 | {type:'delete';pages:number[]}
 | {type:'blank';index:number}
 | {type:'reorder';order:number[]}
 | {type:'add-object';object:PageObject;dataUrl?:string}
 | {type:'update-object';object:PageObject}
 | {type:'delete-objects';ids:string[]}
 | {type:'set-fields';values:Record<string,FieldValue>}
 | {type:'set-metadata';values:Partial<DocumentMetadata>}
 | {type:'add-objects';objects:PageObject[]};
export type FieldValue=string|boolean|string[];
export interface DocumentInfo {annotations:PdfAnnotation[];id:string;name:string;path?:string;revision:number;savedRevision:number;pageCount:number;pages:PageRef[];objects:PageObject[];fields:Record<string,FieldValue>;canUndo:boolean;canRedo:boolean}
/** Field properties, as in Acrobat's Properties dialog (appearance, options, format). */
export interface FieldProps {name?:string;tooltip?:string;required?:boolean;read_only?:boolean;multiline?:boolean;font_size?:number;align?:'left'|'center'|'right';check_style?:'check'|'circle'|'cross'|'diamond'|'square'|'star';appearance?:{border?:string;fill?:string;text_color?:string;width?:number;style?:'solid'|'dashed'|'beveled'|'inset'|'underline'};format?:import('./field-format-catalog').FieldFormatChoice|'none'|'date'|'currency'|'number'|'cpf'|'cnpj'|'cep'|'phone';options?:string[];caption?:string;action?:{type:'none'}|{type:'url';url:string}|{type:'page';page:number}|{type:'reset'}|{type:'print'}|{type:'submit';url:string}}
/** Description fields of the PDF (Info dictionary), editable under Revisar > Propriedades. */
export interface DocumentMetadata {title:string;author:string;subject:string;keywords:string;creator:string;producer:string;created?:string;modified?:string}
export interface DocumentStats {size:number;pageCount:number;words:number;characters:number;charactersNoSpaces:number;lines:number;annotations:number;images:number;fonts:string[];pages:{page:number;words:number;width:number;height:number;content:number;images:number;fonts:number;imageCount:number;total:number}[]}
/** A reply in a comment thread (saved as a PDF /Text annotation "in reply to" its note, as Acrobat does). */
export interface NoteReply {id:string;author:string;text:string;createdAt:string}
/** Input mask of a form field, read from its Acrobat format script. */
export type FieldFormat={kind:'mask'|'date'|'time';mask:string}|{kind:'number';decimals:number;separator:number;currency:string}|{kind:'percent';decimals:number};
/** A bookmark (outline item): `path` is its 1-based position in the tree; `page` the document page index (0-based) or -1 when it points elsewhere. */
export interface Bookmark {path:number[];title:string;page:number;top:number|null;open:boolean;bold?:boolean;children:Bookmark[]}
export type BookmarkEdit={type:'add';title:string;page:number;top?:number;parent?:number[];position?:number}|{type:'rename';path:number[];title:string}|{type:'delete';path:number[]}|{type:'move';path:number[];parent?:number[];position?:number}|{type:'set-page';path:number[];page:number;top?:number}|{type:'auto'}|{type:'style';path:number[];bold:boolean};
/** How often to look for a new version on GitHub. */
export interface UpdatePreferences {frequency:'never'|'startup'|'daily'|'weekly'|'biweekly'|'monthly';lastCheck?:number}
export interface UpdateStatus {frequency:UpdatePreferences['frequency'];lastCheck?:number;repository:string;version:string}
export interface UpdateInfo {version:string;current:string;notes:string;published:string;size:number;assetUrl:string;assetName:string;sha256?:string;manual?:boolean}
export interface WorkspaceState {windowId:number;documents:DocumentInfo[];activeDocumentId?:string;theme:Theme;quickActions:boolean;themeChosen?:boolean}
/** An existing paragraph or image of a page, in the page's unrotated top-left space. */
export interface SourceParagraph {index:number;text:string;rect:Rect;size:number;font:string;family?:string;bold:boolean;italic:boolean;color:string;/** Fill colour the page prints most of the paragraph with, when it could be read. */ink?:string;/** Letter spacing in points, when the printed text is tracked. */tracking?:number;/** Horizontal text scale (1 = none). */scale?:number;/** Baseline pitch as a multiple of the size, for several lines. */lineSpacing?:number;/** Free space around the text, on the unrotated page. */room?:Rect;/** Edge that stays in place when the width changes. */anchor?:'left'|'center'|'right';members?:SourceParagraph[]}
export interface SourceImage {index:number;rect:Rect}
/** Whole-document operations applied by the editing engine (one undo step each). `pages` are 0-based
 * positions in the document; left out, the operation covers every page. */
export type DocumentTool=
 |{kind:'watermark';text:string;opacity:number;/** Degrees counter-clockwise. */rotation:number;color:string;fontSize?:number;behind:boolean;pages?:number[]}
 |{kind:'header-footer';/** Left, centre, right. `<<1>>` is the page number and `<<n>>` the page count. */header:[string,string,string];footer:[string,string,string];font:'Helvetica'|'Times'|'Courier';fontSize:number;color:string;startNumber:number;/** Shrinks the page content so it is not covered. */shrink:boolean;pages?:number[]}
 |{kind:'flatten';comments:boolean;fields:boolean}
 |{kind:'crop';/** Points cut from the left, bottom, right and top. */margins:[number,number,number,number];pages?:number[]}
 |{kind:'redact';find?:string;patterns?:('phone'|'email'|'credit-card'|'date')[];/** Boxes on a page, in that page's own coordinates. */areas?:{page:string;rects:Rect[]}[];wholeWords?:boolean;caseSensitive?:boolean;fill?:string;pages?:number[]};
export interface PdfAResult {path:string|null;/** What the conversion could not fix, or the rules the document breaks. */issues:string[]}
/** A letter-spaced text run as printed (unrotated top-left points): its true words and its spacing. */
export interface TrackedText {x:number;baseline:number;width:number;tracking:number;text:string}
export interface SourceObjects {generation:number;paragraphs:SourceParagraph[];images:SourceImage[];spacing?:TrackedText[]}
export interface ParagraphEdit {paragraph:number;text?:string;size?:number;bold?:boolean;italic?:boolean;underline?:boolean;color?:string;align?:'left'|'center'|'right'|'justify';font?:'helvetica'|'times'|'courier';/** Points to the right and down, on the unrotated page. */dx?:number;dy?:number;/** Width chosen by the user, along the text; left out, the space grows by itself. */width?:number;/** Height of the box the user drew: text inside it is not reduced. */height?:number;charSpacing?:number;scale?:number;lineSpacing?:number;/** Letter spacing of single lines (0-based, in the edited text), when only some lines are tracked. */trackedLines?:{line:number;charSpacing:number}[];generation?:number;members?:{paragraph:number;text?:string;width?:number;/** Sideways offset inside a box sized by hand, along the text. */dx?:number;align?:'left'|'center'|'right';charSpacing?:number;scale?:number}[]}
/** Languages of Revisar's synonym and translation dictionaries. */
export type DictionaryLanguage='pt'|'en'|'es';
export interface SynonymResult {term:string;lang:DictionaryLanguage;/** Dictionary form found when the word itself is inflected. */base?:string;meanings:{label:string;words:string[]}[]}
export interface TranslationResult {term:string;from:DictionaryLanguage;to:DictionaryLanguage;entries:{word:string;translations:string[]}[]}
export interface DictionaryPreferences {synonyms:DictionaryLanguage;from:DictionaryLanguage|'auto';to:DictionaryLanguage}
/** A chapter of the EPUB: its title in the table of contents and the PDF page (0-based) where it starts. */
export interface EpubChapter {title:string;page:number;level:1|2}
export interface EpubAnalysis {pages:number;chapters:EpubChapter[];source:'outline'|'headings'|'none';title:string;author:string;footnotes:number}
export interface EpubOptions {title:string;author:string;year?:string;genre?:string;publisher?:string;description?:string;language:'pt-BR'|'en'|'es';chapters:EpubChapter[];/** PNG or JPEG data URL. */cover?:string}
/** An opened EPUB, sanitized: one HTML string of all chapters (ids prefixed per chapter) and the book's CSS. */
export interface BookContent {token:string;name:string;id:string;title:string;author:string;language:string;cover?:string;toc:{title:string;chapter:number;anchor?:string;level:number}[];chapters:number;html:string;css:string;/** True when the book has no table of contents and one entry per file was made up. */tocGenerated?:boolean;/** The file on this computer, for the recent files list. */path?:string}
/** A comic archive open in the reader: its page names in reading order; images come one by one. */
export interface ComicContent {token:string;id:string;title:string;name:string;path:string;names:string[]}
export interface Signature {id:string;name:string;dataUrl:string;createdAt:string}
export interface AiConfig {provider:'openai'|'gemini'|'compatible';model:string;baseUrl:string;hasKey:boolean}
export type ExportFormat='pdf'|'image-pdf'|'docx'|'xlsx'|'pptx'|'png'|'txt';
export interface ExportOptions {format:ExportFormat;mode?:'editable'|'fidelity';dpi?:number}
export interface AppPrompt {id:string;title:string;message:string;detail?:string;/** Names listed under the message, such as the documents not saved yet. */items?:string[];buttons:string[];defaultId:number;cancelId:number;/** Index of the destructive answer, drawn in red. */danger?:number;tone?:'question'|'danger'|'info'|'close'|'unsaved';/** Asks for a secret typed in the dialog (a document's password). */input?:'password'}
export type CompressLevel='lossless'|'high'|'medium'|'low'|'extreme'|'target';
export interface CompressOptions {level:CompressLevel;targetMb?:number;metadata:boolean;bookmarks:boolean;attachments:boolean;comments:boolean}
export type FieldType='text'|'date'|'checkbox'|'radio'|'combo'|'list'|'button'|'image'|'signature';
export interface Certificate {id:string;name:string;issuer:string;validTo:string;icp:boolean;kind:string}
export interface ProtectOptions {openPassword?:string;permissionsPassword?:string;printing:'none'|'low'|'high';changes:'none'|'pages'|'fill-sign'|'comment-fill-sign'|'any-except-extract';copy:boolean;encryption:'aes-256'|'aes-128'|'rc4-128'}
export interface SignOptions {certificate:string;password?:string;page:string|null;rect:Rect|null;/** Empty signature field to sign (its page and rect give the stamp's place). */field?:string;reason:string;location:string;showName:boolean;signatureImage?:string}
export interface QuickFile {path:string;name:string;pages?:number;error?:string}
export interface QuickState {action:'combine'|'convert';files:QuickFile[];theme:Theme}
export interface GcpBridge {
 moveDocumentTab(id:string,beforeId?:string):Promise<void>;
 onLanguage(listener:(settings:LanguageSettings)=>void):()=>void;
 getLanguage():Promise<LanguageSettings>;
 setLanguage(language:LanguagePreference,ocr:LanguagePreference):Promise<LanguageSettings>;
 getWorkspace():Promise<WorkspaceState>;
 onWorkspace(listener:(state:WorkspaceState)=>void):()=>void;
 onAction(listener:(action:string)=>void):()=>void;
 getBase(id:string):Promise<Uint8Array>;
 getUpdateStatus():Promise<UpdateStatus>;
 /** Models the key can use; `probe` tests one; `findFreeModel` tries light models until one answers. */
 listAiModels(input:{provider:AiConfig['provider'];baseUrl:string;key?:string}):Promise<{id:string;label:string}[]>;
 probeAiModel(input:{provider:AiConfig['provider'];baseUrl:string;model:string;key?:string}):Promise<{ok:boolean;message?:string;freeTierBlocked?:boolean}>;
 findFreeAiModel(input:{provider:AiConfig['provider'];baseUrl:string;key?:string}):Promise<{model:string|null;paid:boolean;tried:{id:string;message:string}[]}>;
 /** Novidades of the installed version, once after it changes (null otherwise or on a first install). */
 whatsNew():Promise<{versao:string;data:string;itens:string[]}|null>;
 saveUpdateSettings(input:{frequency?:UpdatePreferences['frequency']}):Promise<UpdateStatus>;
 checkUpdates():Promise<UpdateInfo|null>;
 pendingUpdate():Promise<UpdateInfo|null>;
 installUpdate():Promise<void>;
 listBookmarks(id:string):Promise<Bookmark[]>;
 editBookmarks(id:string,edit:BookmarkEdit):Promise<number>;
 editSourceImage(id:string,page:string,input:{image:number;action:'move'|'resize'|'rotate'|'flip_horizontal'|'flip_vertical'|'replace'|'delete';from?:Rect;to?:Rect;quarters?:1|-1;dataUrl?:string}):Promise<void>;
 exportSourceImage(id:string,page:string,image:number,save:boolean):Promise<string|null>;
 getFieldFormats(base:string):Promise<Record<string,FieldFormat>>;
 getImageFields(base:string):Promise<string[]>;
 /** Signature fields that already hold a digital signature. */
 getSignedFields(base:string):Promise<string[]>;
 setFieldImage(id:string,page:string,field:string):Promise<void>;
 openFormLink(url:string):Promise<void>;
 getComparisonPdf(id:string):Promise<Uint8Array>;
 setFullscreen(enabled?:boolean):Promise<boolean>;
 getAsset(id:string):Promise<string>;
 openFiles(paths?:string[]):Promise<void>;
 newDocument(options?:BlankOptions):Promise<void>;
 listScanners():Promise<ScannerDevice[]>;
 scannerCapabilities(id:string,source?:string):Promise<ScannerCapabilities>;
 scanPages(options:ScanOptions):Promise<ScanPage[]>;
 scannedPages():Promise<ScanPage[]>;
 removeScannedPage(id:string):Promise<void>;
 cancelScan():Promise<void>;
 discardScans():Promise<void>;
 finishScans(pages:ScanSelection[],target?:{id:string;revision:number;index:number}):Promise<string>;
 diagnoseDevices(input:{kind:'scanner'|'printer';errorText?:string;deviceName?:string;knownDevices?:string[]}):Promise<DeviceDiagnosticReport>;
 runDeviceFix(actionId:string):Promise<DeviceFixResult>;
 activateDocument(id:string):Promise<void>;
 closeDocument(id:string):Promise<void>;
 detachDocument(id:string):Promise<void>;
 attachDocument(id:string,sourceWindowId:number):Promise<void>;
 newWindow():Promise<void>;
 applyOperation(id:string,operation:PdfOperation,revision:number):Promise<void>;
 transferPages(input:{sourceId:string;targetId:string;pages:number[];index:number;move:boolean;sourceRevision:number;targetRevision:number}):Promise<void>;
 undo(id:string):Promise<void>;
 redo(id:string):Promise<void>;
 saveDocument(id:string,saveAs?:boolean):Promise<string|null>;
 exportDocument(id:string,options:ExportOptions):Promise<string|null>;
 combineDocuments(ids:string[]):Promise<void>;
 getSourceObjects(id:string,page:string):Promise<SourceObjects>;
 editParagraph(id:string,page:string,edit:ParagraphEdit):Promise<void>;
 deleteSourceText(id:string,page:string,input:{generation:number;paragraphs:number[]}):Promise<void>;
 moveSourceObjects(id:string,page:string,input:{generation:number;objects:{kind:'text'|'image';index:number}[];dx:number;dy:number}):Promise<void>;
 listFonts():Promise<string[]>;
 copyPages(id:string,pages:number[],cut:boolean,revision:number):Promise<number>;
 pastePages(id:string,index:number,revision:number):Promise<number>;
 addFormField(id:string,page:string,input:{type:FieldType;rect:Rect;options?:string[];name?:string;format?:import('./field-format-catalog').FieldFormatChoice}):Promise<string>;
 getProperties(id:string):Promise<DocumentMetadata&{version:string;encrypted:boolean;path?:string;fileSize?:number;pageCount:number;pageSize:{width:number;height:number}}>;
 documentStats(id:string):Promise<DocumentStats>;
 openFiscalXml():Promise<void>;
 listPrinters():Promise<PrinterInfo[]>;
 printPreview(id:string,pages:number[]):Promise<PrintRaster[]>;
 printPages(id:string,input:PrintRequest):Promise<void>;
 setFormFieldProps(id:string,page:string,field:string,props:FieldProps):Promise<void>;
 detectFormFields(id:string):Promise<number>;
 exportFormData(id:string,format:'csv'|'xml'|'xfdf'|'txt'):Promise<string|null>;
 protectDocument(id:string,options:ProtectOptions):Promise<string|null>;
 removeHiddenData(id:string,categories:string[]):Promise<void>;
 /** Applies a whole-document tool; the answer is the number of redaction marks, when the engine reports it. */
 applyDocumentTool(id:string,tool:DocumentTool):Promise<number|null>;
 /** Saves a PDF/A copy; `path` is null when the user cancelled. */
 savePdfA(id:string,level:'2b'|'3b'):Promise<PdfAResult|null>;
 verifyPdfA(id:string,level:'2b'|'3b'):Promise<string[]>;
 /** Fills the form from an XFDF, FDF, XML, CSV or text file the user picks; false when cancelled. */
 importFormData(id:string):Promise<boolean>;
 listCertificates():Promise<Certificate[]>;
 chooseCertificate():Promise<Certificate|null>;
 signDocument(id:string,options:SignOptions):Promise<string|null>;
 checkSignatures(id:string):Promise<{name:string;status:string;signer:string;date:string;explanation:string}[]>;
 compressPreview(id:string,options:CompressOptions):Promise<{original:number;size:number;reachedTarget?:boolean;appliedPpi?:number;appliedQuality?:number}>;
 compressApply(id:string,options:CompressOptions,mode:'apply'|'save'):Promise<string|null>;
 extractPages(id:string,pages:number[],mode:'tab'|'file'|'files'):Promise<string|null>;
 insertFromFile(id:string,index:number,revision:number):Promise<void>;
 insertPaths(id:string,index:number,paths:string[],revision:number):Promise<void>;
 pathsForFiles(files:File[]):string[];
 replacePages(id:string,pages:number[],revision:number):Promise<void>;
 splitDocument(id:string,input:{every?:number;maxMb?:number;compress?:CompressOptions}):Promise<string|null>;
 analyzeEpub(id:string):Promise<EpubAnalysis>;
 epubPagePreview(id:string,page:number):Promise<string>;
 exportEpub(id:string,options:EpubOptions):Promise<string|null>;
 openBookFile(path?:string):Promise<void>;
 readBook(token:string):Promise<BookContent>;
 readComic(token:string):Promise<ComicContent>;
 comicPage(token:string,index:number):Promise<{type:string;data:Uint8Array}>;
 getSavedColors():Promise<string[]>;
 setSavedColors(colors:string[]):Promise<string[]>;
 getDictionaryPreferences():Promise<DictionaryPreferences>;
 lookupSynonyms(text:string,lang:DictionaryLanguage):Promise<SynonymResult>;
 lookupTranslation(text:string,from:DictionaryLanguage|'auto',to:DictionaryLanguage):Promise<TranslationResult>;
 translateWithAi(text:string,to:DictionaryLanguage):Promise<string>;
 setDictionaryPreferences(preferences:DictionaryPreferences):Promise<DictionaryPreferences>;
 /** Backup file and Google Drive sync of signatures, preferences and interface choices. */
 backupStatus():Promise<{drive:{available:boolean;configured:boolean;custom:boolean;connected:boolean;email:string;lastSync:string;auto:boolean}}>;
 exportBackup(local:Record<string,string>,password?:string):Promise<string|null>;
 importBackup(local:Record<string,string>,password?:string,path?:string):Promise<null|{path:string;needsPassword:true}|{path:string;local:Record<string,string>;signatures:number}>;
 driveUseClientFile():Promise<boolean>;
 driveForgetClient():Promise<void>;
 driveConnect():Promise<string>;
 driveDisconnect():Promise<void>;
 driveSetAuto(auto:boolean):Promise<void>;
 driveSync(local:Record<string,string>):Promise<{local:Record<string,string>;signatures:number;lastSync:string}>;
 getSignatures():Promise<Signature[]>;
 saveSignature(signature:{id?:string;name:string;dataUrl:string}):Promise<Signature[]>;
 deleteSignature(id:string):Promise<Signature[]>;
 chooseImage():Promise<{dataUrl:string;name:string}|null>;
 setTheme(theme:Theme):Promise<void>;
 getAiConfig():Promise<AiConfig>;
 saveAiConfig(config:Omit<AiConfig,'hasKey'>&{key?:string}):Promise<AiConfig>;
 askAi(id:string,question:string):Promise<string>;
 getAiUsage():Promise<import('./ai-usage').AiUsage>;
 runOcr(id:string,pages?:number[]):Promise<void>;
 installContextMenu(enabled:boolean):Promise<void>;
 openExternal(url:string):Promise<void>;
 /** A web, e-mail or phone link clicked in a document, opened by the system's browser or e-mail program. */
 openLink(url:string):Promise<void>;
 copyText(text:string):Promise<void>;
 printDocument(id:string):Promise<void>;
 openQuick(action:'combine'|'convert'):Promise<void>;
 onPrompt(listener:(prompt:AppPrompt)=>void):()=>void;
 answerPrompt(id:string,index:number,text?:string):Promise<void>;
 getQuickState():Promise<QuickState|null>;
 onQuickState(listener:(state:QuickState)=>void):()=>void;
 quickAddFiles():Promise<void>;
 quickRun(input:{files:{path:string;range:string}[];name:string;folder:string|null}):Promise<string[]>;
 quickChooseFolder():Promise<string|null>;
 quickReveal(path:string):Promise<void>;
 quickOpen(paths:string[]):Promise<void>;
}
declare global {interface Window {gcp:GcpBridge}}
