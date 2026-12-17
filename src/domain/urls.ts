/** 学生用のURL（このアプリを開いているアドレスを基準にする） */
export function studentUrl(code: string): string {
  return `${location.origin}/s/${code}`
}
