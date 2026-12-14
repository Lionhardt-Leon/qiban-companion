package com.qiban.companion;
import java.util.*;
import java.util.regex.*;

/** Port of the Foundation parser + Phase 7A bilingual emotion director & interjection anti-shattering. */
final class SpokenDialogue {
    static final String INSTRUCTION="reply 可保留动作、外貌、心理活动；另给 speech_zh 字符串，只写角色实际说出口的中文台词。纯动作／纯心理填空字符串。speech_ja 只翻译实际台词，不新增对白。";
    static final List<String> EMOTIONS=List.of("neutral","soft","shy","intimate","tease","happy","angry","sad");
    record EmotionResult(String cleanText,String emotion){}
    record Segment(String text,String lang,String emotion,int pauseMs){}
    record Prosody(float speedMultiplier,float temperature,int topK,float topP,float repetitionPenalty,int pauseMs,float gainDb){}

    private static final String[] MENTAL={"心想","心里想","心中想","心里说","内心","心理","暗想","默想","腹诽","thought to herself","thought to himself","thinking to herself","thinking to himself"};
    private static final String[] STAGES={"微微","轻轻","缓缓","轻声","柔声","低声","脸颊","眼睛","眼神","眼眸","肩膀","指尖","双唇","唇角","嘴角","抬手","抬起","低头","转身","转过","垂下","偏过","侧过","看着","望着","笑着","笑了","说道","说着","回答道","问道","心想","心里","内心","默默","呼吸","脸红","害羞地","smile","blush","whisper","looks at","turns","nods"};
    private static final String[] TAGS={"台词：","台词:","对白：","对白:","对话：","对话:","说：","说:","答：","答:","speech:"};
    private static final Pattern EMO_TAG_PATTERN=Pattern.compile("(?i)\\[\\s*emo\\s*:\\s*([a-z]+)\\s*\\]");
    private static final Pattern JA_KANA_PATTERN=Pattern.compile("[\\u3040-\\u309F\\u30A0-\\u30FF]");
    private static final String SHORT_ZH_CHARS="嗯啊唔呜哈哼嘶哦呃哟唉哎呀哇嘿喂呐嘛噢咦吁嘘呵呼";
    private static final String SHORT_JA_CHARS="んあいうえおふはくえっッーぅぁぃぇぉほや";
    private static final Set<String> SHORT_JA_TOKENS=Set.of("ん","んっ","んー","んっー","あっ","あ","ああ","あー","ふぅ","ふう","ふっ","くっ","はぁ","はあ","はっ","えっ","え","ええ","うん","うっ","うぅ","おっ","やっ");
    private static final List<Map.Entry<String,String[]>> EMOTION_KEYWORDS=List.of(
        Map.entry("intimate",new String[]{"轻喘","喘息","喘气","发颤","颤音","颤抖","湿热","软糯","呻吟","吐息","热气","气息微乱","气息不稳","沙哑","耳畔","贴近耳边","轻吻","亲吻","息遣い","喘ぎ","震え","あえぎ","息が荒","熱っぽい"}),
        Map.entry("shy",new String[]{"羞涩","脸红","害羞","支吾","窘迫","红着脸","微红","羞赧","不好意思","别过脸","扭捏","吞吞吐吐","照れ","恥ずかし","赤面","頬を染","もじもじ"}),
        Map.entry("angry",new String[]{"冷哼","嗔怒","威严","生气","冷声","厉声","哼了一声","恼怒","怒气","怒意","斥责","咬牙","不悦","皱眉","厳しい","怒る","怒っ","睨む","ムッ","苛立"}),
        Map.entry("sad",new String[]{"委屈","哽咽","叹气","叹息","悲伤","难过","眼泪","泪光","眼眶","抽泣","低落","失落","哀伤","黯然","悲しい","涙","泣く","泣き","ため息","寂しい","しょんぼり","切ない"}),
        Map.entry("tease",new String[]{"轻笑","逗弄","勾唇","调侃","坏笑","戏谑","打趣","狡黠","眨眼","挑眉","偷笑","笑眯眯","ふふ","くす","からかう","悪戯","いたずら","ニヤリ","にやり","揶揄"}),
        Map.entry("happy",new String[]{"开心","欣喜","笑逐颜开","高兴","欢快","喜悦","雀跃","明媚","灿烂","微笑","展颜","眉眼弯弯","兴奋","愉快","嬉しい","うれし","楽し","笑顔","微笑む","にっこり","わくわく"}),
        Map.entry("soft",new String[]{"轻声","柔声","低声","耳语","低语","呢喃","轻语","细语","轻柔","温柔","柔和","悄声","小声","喃喃","ささやく","囁く","囁き","優しく","そっと","静かに","柔らかく"})
    );

    static String normalizeEmotion(String raw){
        if(raw==null)return "neutral";
        String k=raw.trim().toLowerCase(Locale.ROOT);
        if(EMOTIONS.contains(k))return k;
        return switch(k){
            case "teasing","playful","smirk"->"tease";
            case "whisper","gentle","warm","calm"->"soft";
            case "breathy","breath","sensual","tender"->"intimate";
            case "blush","bashful","flustered"->"shy";
            case "mad","stern"->"angry";
            case "sorrow","lonely","cry"->"sad";
            case "joy","cheerful","excited"->"happy";
            default->"neutral";
        };
    }

    static String normalizeActingIntensity(String raw){
        if(raw==null)return "delicate";
        String k=raw.trim().toLowerCase(Locale.ROOT);
        return List.of("subtle","delicate","expressive").contains(k)?k:"delicate";
    }

    static Prosody prosodyFor(String emotion,String actingIntensity){
        String emo=normalizeEmotion(emotion);
        String intensity=normalizeActingIntensity(actingIntensity);
        Prosody base=switch(emo){
            case "soft"->new Prosody(0.90f,0.74f,12,0.86f,1.32f,180,-1.5f);
            case "shy"->new Prosody(0.88f,0.84f,15,0.90f,1.32f,220,-0.8f);
            case "intimate"->new Prosody(0.83f,0.86f,14,0.88f,1.28f,260,-1.8f);
            case "tease"->new Prosody(1.04f,0.88f,18,0.92f,1.35f,110,0.0f);
            case "happy"->new Prosody(1.05f,0.86f,16,0.92f,1.35f,110,0.5f);
            case "angry"->new Prosody(0.96f,0.78f,14,0.88f,1.38f,140,0.8f);
            case "sad"->new Prosody(0.86f,0.72f,12,0.85f,1.34f,240,-1.0f);
            default->new Prosody(1.00f,0.80f,15,0.90f,1.35f,120,0.0f);
        };
        if(intensity.equals("delicate")||emo.equals("neutral"))return base;
        float s=intensity.equals("subtle")?0.50f:1.25f;
        float speed=Math.max(0.78f,Math.min(1.15f,1.00f+(base.speedMultiplier()-1.00f)*s));
        float temp=Math.max(0.65f,Math.min(1.00f,0.80f+(base.temperature()-0.80f)*s));
        int topK=Math.max(8,Math.min(24,Math.round(15.0f+(base.topK()-15)*s)));
        float topP=Math.max(0.80f,Math.min(0.96f,0.90f+(base.topP()-0.90f)*s));
        float rep=Math.max(1.15f,Math.min(1.50f,1.35f+(base.repetitionPenalty()-1.35f)*s));
        int pause=Math.max(80,Math.min(360,Math.round(120.0f+(base.pauseMs()-120)*s)));
        float gain=Math.max(-3.0f,Math.min(1.5f,base.gainDb()*s));
        return new Prosody(speed,temp,topK,topP,rep,pause,gain);
    }

    static String detectEmotionFromCue(String cue){
        if(cue==null||cue.isEmpty())return null;
        String lower=cue.trim().toLowerCase(Locale.ROOT);
        for(Map.Entry<String,String[]> entry:EMOTION_KEYWORDS){
            for(String w:entry.getValue())if(lower.contains(w))return entry.getKey();
        }
        return null;
    }

    static EmotionResult extractEmotion(String input){
        if(input==null||input.isEmpty())return new EmotionResult("","neutral");
        String found="neutral";
        Matcher m=EMO_TAG_PATTERN.matcher(input);
        if(m.find())found=normalizeEmotion(m.group(1));
        String cleaned=m.replaceAll("").trim();
        if(found.equals("neutral")){
            for(StageToken tok:tokenizeStages(cleaned)){
                if(tok.isStage()){
                    String cue=detectEmotionFromCue(tok.text());
                    if(cue!=null){found=cue;break;}
                }
            }
        }
        return new EmotionResult(cleaned,found);
    }

    private static boolean contains(String s,String[] words){s=s.toLowerCase(Locale.ROOT);for(String w:words)if(s.contains(w))return true;return false;}
    private static String prepare(String s,boolean emphasis){
        if(s==null)return "";
        s=EMO_TAG_PATTERN.matcher(s).replaceAll("");
        s=s.replaceAll("```[\\s\\S]*?```","")
           .replaceAll("(?is)<(think|analysis|reasoning|state)\\b[^>]*>[\\s\\S]*?(?:</\\1>|$)","")
           .replaceAll("(?s)\\[状态\\][\\s\\S]*?(?:\\[/状态\\]|$)","")
           .replaceAll("(?s)【状态】[\\s\\S]*?(?:【/状态】|$)","")
           .replaceAll("(?i)\\[\\s*(?:act|sticker|expr|expression)\\s*:[^\\]\\r\\n]*\\]","")
           .replaceAll("https?://\\S+","");
        return emphasis?s.replaceAll("(?s)(?<!\\*)\\*(?!\\*)(.+?)(?<!\\*)\\*(?!\\*)",""):s;
    }
    private static boolean mental(String s){String[] v=s.toLowerCase(Locale.ROOT).trim().split("[。！？!?\\n；;]",-1);return contains(v[v.length-1],MENTAL);}
    private static String stripPunctuation(String s){return s.replaceAll("^[\\p{P}\\s]+|[\\p{P}\\s]+$","");}
    private static boolean narration(String s){for(String line:s.split("\\n",-1)){String v=stripPunctuation(line).toLowerCase(Locale.ROOT);if(v.matches("(?s)^(?:旁白|动作|心理活动|心理|内心独白|神态|外貌|身体描写|表情|舞台说明|narration|action|thoughts?)\\s*[:：].*"))return true;if(v.matches("^(?:她|他|恩雅|芬妮)[^。！？!?\\n]{0,80}(?:说|问|答)[:：]?$"))return true;if(Pattern.compile("^(?:她|他|少女|女孩|女人|角色|恩雅|芬妮|she\\b|he\\b)").matcher(v).find()&&contains(v,STAGES))return true;if(v.matches("^(?:却|又|轻声|柔声|低声|笑着)?(?:说|说道|回答|问道)\\s*[:：，,]?"))return true;}return false;}
    private record Quote(int start,int end,String text,String before){}
    private static List<Quote> quotes(String s){ArrayList<Quote> out=new ArrayList<>();int previous=0;Map<Character,Character> pairs=Map.of('“','”','「','」','『','』','"','"');for(int i=0;i<s.length();i++){Character close=pairs.get(s.charAt(i));if(close==null)continue;int scan=i+1,depth=1;for(;scan<s.length();scan++){char c=s.charAt(scan);if(c==close){if(--depth==0)break;}else if(s.charAt(i)!='"'&&c==s.charAt(i))depth++;}if(scan==s.length())break;out.add(new Quote(i,scan+1,s.substring(i+1,scan),s.substring(previous,i)));previous=scan+1;i=scan;}return out;}
    private static boolean matchesClose(char expected,char actual){return actual==expected||(expected=='）'&&actual==')')||(expected==')'&&actual=='）');}
    private static String stages(String s){StringBuilder out=new StringBuilder();Map<Character,Character> pairs=Map.of('（','）','(',')','【','】','[',']');for(int i=0;i<s.length();i++){Character close=pairs.get(s.charAt(i));if(close==null){out.append(s.charAt(i));continue;}ArrayDeque<Character> stack=new ArrayDeque<>();stack.push(close);int begin=i+1,scan=begin;for(;scan<s.length();scan++){char c=s.charAt(scan);if(pairs.containsKey(c)){stack.push(pairs.get(c));if(stack.size()>32)return out.toString();}else if(matchesClose(stack.peek(),c)){stack.pop();if(stack.isEmpty())break;}}if(scan==s.length())break;String inner=s.substring(begin,scan).trim();if(s.charAt(i)=='（'||s.charAt(i)=='('){String tag=tag(inner);if(tag!=null)out.append(' ').append(explicit(inner.substring(tag.length()))).append(' ');else if(!mental(inner)&&!quotes(inner).isEmpty())out.append(' ').append(dialogue(inner)).append(' ');else if(!mental(inner)&&!inner.contains("想了想")&&!contains(inner,STAGES)&&Pattern.compile("^(?:我|你|我们|咱|你好|欢迎|嗯|唔|谢谢|对不起|别|请|おかえり|ただいま|うん|はい)").matcher(inner).find())out.append(' ').append(inner).append(' ');}i=scan;}return out.toString();}
    private static String tag(String s){for(String t:TAGS)if(s.toLowerCase(Locale.ROOT).startsWith(t))return t;return null;}
    private static String remainder(String s){ArrayList<String> lines=new ArrayList<>();for(String line:s.split("\\n",-1)){String v=line.trim();if(narration(v))continue;String t=tag(v);lines.add(t==null?v:v.substring(t.length()));}return String.join("\n",lines);}
    static boolean words(String s){return s!=null&&s.codePoints().anyMatch(Character::isLetterOrDigit);}
    private static String finish(String s){s=s.replaceAll("[*_`#>]","").replaceAll("[ \\t]{2,}"," ").trim();return words(s)?s:"";}
    static String explicit(String s){return finish(stages(prepare(s,false)));}
    static String dialogue(String s){String text=stages(prepare(s,true));List<Quote> q=quotes(text);if(q.isEmpty())return finish(remainder(text));StringBuilder outside=new StringBuilder();int cursor=0;for(Quote v:q){outside.append(text,cursor,v.start);cursor=v.end;}outside.append(text.substring(cursor));if(!stripPunctuation(outside.toString()).isEmpty()&&!narration(outside.toString())&&q.stream().noneMatch(v->mental(v.before)))return finish(remainder(text));ArrayList<String> pieces=new ArrayList<>();int previous=0;for(Quote v:q){String prefix=remainder(text.substring(previous,v.start));if(words(prefix))pieces.add(prefix);if(!mental(v.before)){String line=explicit(v.text);if(words(line))pieces.add(line);}previous=v.end;}String tail=remainder(text.substring(previous));if(words(tail))pieces.add(tail);return finish(String.join("\n",pieces));}

    static String effectiveWords(String s){
        if(s==null||s.isEmpty())return "";
        StringBuilder sb=new StringBuilder();
        s.codePoints().filter(Character::isLetterOrDigit).forEach(sb::appendCodePoint);
        return sb.toString();
    }

    static boolean isShortInterjection(String s){
        String cleaned=effectiveWords(s);
        int len=cleaned.codePointCount(0,cleaned.length());
        if(len==0||len>3)return false;
        if(SHORT_JA_TOKENS.contains(cleaned))return true;
        boolean allZh=true;
        for(int i=0;i<cleaned.length();i++)if(SHORT_ZH_CHARS.indexOf(cleaned.charAt(i))<0){allZh=false;break;}
        if(allZh)return true;
        if(JA_KANA_PATTERN.matcher(cleaned).find()){
            for(int i=0;i<cleaned.length();i++)if(SHORT_JA_CHARS.indexOf(cleaned.charAt(i))<0)return false;
            return true;
        }
        return false;
    }

    static String detectLanguage(String text,String fallback){
        if(text!=null&&JA_KANA_PATTERN.matcher(text).find())return "ja";
        return "ja".equals(fallback)?"ja":"zh";
    }

    static List<Segment> mergeShortInterjections(List<Segment> segments){
        ArrayList<Segment> out=new ArrayList<>();
        Segment pending=null;
        for(Segment seg:segments){
            if(isShortInterjection(seg.text())){
                pending=pending==null?seg:new Segment(pending.text()+seg.text(),pending.lang(),pending.emotion(),pending.pauseMs());
                continue;
            }
            if(pending!=null){
                String emo=!seg.emotion().equals("neutral")?seg.emotion():pending.emotion();
                int pause=prosodyFor(emo,"delicate").pauseMs();
                out.add(new Segment(pending.text()+seg.text(),seg.lang().isEmpty()?pending.lang():seg.lang(),emo,pause));
                pending=null;
            }else out.add(seg);
        }
        if(pending!=null){
            if(!out.isEmpty()){
                Segment last=out.remove(out.size()-1);
                String emo=!last.emotion().equals("neutral")?last.emotion():pending.emotion();
                int pause=prosodyFor(emo,"delicate").pauseMs();
                out.add(new Segment(last.text()+pending.text(),last.lang(),emo,pause));
            }else out.add(pending);
        }
        return out;
    }

    private static List<String> splitLongPiece(String piece){
        if(piece.length()<=48)return List.of(piece);
        ArrayList<String> out=new ArrayList<>();
        String rest=piece;
        while(rest.length()>48){
            int cut=-1;
            for(int i=Math.min(48,rest.length()-1);i>=28;i--){
                if("，、,；;".indexOf(rest.charAt(i))>=0&&!isShortInterjection(rest.substring(0,i+1).trim())){cut=i+1;break;}
            }
            if(cut<0){
                for(int i=48;i<Math.min(rest.length(),60);i++)if("，、,；;。！？!?".indexOf(rest.charAt(i))>=0){cut=i+1;break;}
            }
            if(cut<0)cut=Math.min(44,rest.length());
            String head=rest.substring(0,cut).trim();
            if(!head.isEmpty())out.add(head);
            rest=rest.substring(cut).trim();
        }
        if(!rest.isEmpty())out.add(rest);
        return out;
    }

    private static List<String> splitPreservingBreath(String text){
        ArrayList<String> raw=new ArrayList<>();
        StringBuilder buf=new StringBuilder();
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            buf.append(c);
            if("。！？!?\n".indexOf(c)>=0){
                String cleaned=finish(buf.toString()).replaceAll("^[“”「」『』\"'\\s]+|[“”「」『』\"'\\s]+$","");
                if(!cleaned.isEmpty())raw.add(cleaned);
                buf.setLength(0);
            }
        }
        String tail=finish(buf.toString()).replaceAll("^[“”「」『』\"'\\s]+|[“”「」『』\"'\\s]+$","");
        if(!tail.isEmpty())raw.add(tail);
        ArrayList<String> out=new ArrayList<>();
        for(String p:raw)for(String sub:splitLongPiece(p))if(!effectiveWords(sub).isEmpty())out.add(sub);
        return out;
    }

    private record StageToken(boolean isStage,String text){}
    private static List<StageToken> tokenizeStages(String text){
        ArrayList<StageToken> tokens=new ArrayList<>();
        Map<Character,Character> closing=Map.of('（','）','(',')','【','】','[',']');
        StringBuilder buf=new StringBuilder();
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            Character close=closing.get(c);
            if(close!=null){
                ArrayDeque<Character> stack=new ArrayDeque<>();stack.push(close);
                int begin=i+1,scan=begin;
                for(;scan<text.length();scan++){
                    char item=text.charAt(scan);
                    if(closing.containsKey(item)){stack.push(closing.get(item));if(stack.size()>32)break;}
                    else if(matchesClose(stack.peek(),item)){stack.pop();if(stack.isEmpty())break;}
                }
                if(scan<text.length()&&stack.isEmpty()){
                    if(buf.length()>0){tokens.add(new StageToken(false,buf.toString()));buf.setLength(0);}
                    tokens.add(new StageToken(true,text.substring(begin,scan).trim()));
                    i=scan;continue;
                }
                if(buf.length()>0){tokens.add(new StageToken(false,buf.toString()));buf.setLength(0);}
                break;
            }
            if(c=='*'&&(i==0||text.charAt(i-1)!='*')&&(i+1>=text.length()||text.charAt(i+1)!='*')){
                int end=text.indexOf('*',i+1);
                if(end>i+1&&end-i<=200&&(end+1>=text.length()||text.charAt(end+1)!='*')&&!text.substring(i+1,end).contains("\n\n")){
                    if(buf.length()>0){tokens.add(new StageToken(false,buf.toString()));buf.setLength(0);}
                    tokens.add(new StageToken(true,text.substring(i+1,end).trim()));
                    i=end;continue;
                }
            }
            buf.append(c);
        }
        if(buf.length()>0)tokens.add(new StageToken(false,buf.toString()));
        return tokens;
    }

    static List<Segment> directSegments(String input,String defaultLang,String emotionOverride){
        if(input==null||input.isEmpty())return List.of();
        String forced=(emotionOverride!=null&&!emotionOverride.trim().isEmpty()&&!emotionOverride.equalsIgnoreCase("auto")&&!emotionOverride.equalsIgnoreCase("neutral"))?normalizeEmotion(emotionOverride):null;
        String tagEmo="neutral";
        Matcher em=EMO_TAG_PATTERN.matcher(input);
        if(em.find())tagEmo=normalizeEmotion(em.group(1));
        String pre=prepare(input,false);
        List<StageToken> tokens=tokenizeStages(pre);
        ArrayList<Segment> raw=new ArrayList<>();
        String pendingCue=null;
        for(int i=0;i<tokens.size();i++){
            StageToken tok=tokens.get(i);
            if(tok.isStage()){String cue=detectEmotionFromCue(tok.text());if(cue!=null)pendingCue=cue;continue;}
            String spoken=dialogue(tok.text());
            String inlineCue=detectEmotionFromCue(tok.text());
            boolean hasSpeechAfterNext=false;
            for(int j=i+2;j<tokens.size();j++)if(!tokens.get(j).isStage()&&!effectiveWords(tokens.get(j).text()).isEmpty()){hasSpeechAfterNext=true;break;}
            String trailingCue=(i+1<tokens.size()&&tokens.get(i+1).isStage()&&!hasSpeechAfterNext)?detectEmotionFromCue(tokens.get(i+1).text()):null;
            String emo=forced!=null?forced:(pendingCue!=null?pendingCue:(inlineCue!=null?inlineCue:(trailingCue!=null?trailingCue:tagEmo)));
            if(!effectiveWords(spoken).isEmpty()){
                int pause=prosodyFor(emo,"delicate").pauseMs();
                for(String piece:splitPreservingBreath(spoken)){
                    raw.add(new Segment(piece,detectLanguage(piece,defaultLang),emo,pause));
                }
                pendingCue=null;
            }
        }
        return mergeShortInterjections(raw);
    }

    static List<String> sentences(String text){
        ArrayList<Segment> wrapped=new ArrayList<>();
        for(String piece:splitPreservingBreath(text==null?"":text)){
            wrapped.add(new Segment(piece,"zh","neutral",120));
        }
        ArrayList<String> out=new ArrayList<>();
        for(Segment seg:mergeShortInterjections(wrapped))out.add(seg.text());
        return out;
    }
}
