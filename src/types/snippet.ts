export interface TextSnippet {
  type: 'text';
  id: number;
  title: string;
  content: string;
}

export interface ImageSnippet {
  type: 'image';
  id: number;
  title: string;
  imageId: string;
  width: number;
  height: number;
  size: number;
}

export type SnippetItem = TextSnippet | ImageSnippet;
