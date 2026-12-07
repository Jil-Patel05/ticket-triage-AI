import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function ConversationMarkdown({ body }: { body: string }) {
  return (
    <div className="conversation-markdown">
      <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={['img']}
        components={{ a: ({ href, children }) => <a href={href} rel="noopener noreferrer">{children}</a> }}>{body}</ReactMarkdown>
    </div>
  )
}
