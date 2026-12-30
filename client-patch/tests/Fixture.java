import com.jpexs.decompiler.flash.SWF;
import com.jpexs.decompiler.flash.tags.*;
import com.jpexs.decompiler.flash.abc.avm2.parser.script.ActionScript3Parser;
import java.io.FileOutputStream;

class Fixture {
    public static void main(String[] args) throws Exception {
        SWF.initPlayer();
        SWF swf = new SWF();
        swf.version = 20;
        FileAttributesTag attributes = new FileAttributesTag(swf);
        attributes.actionScript3 = true;
        swf.addTag(attributes);
        add(swf, "core", "DevConfig", "public static var sdkDummy:Boolean = false;");
        add(swf, "gbits", "DevConfig_gf_android",
            "public static var host:String=\"shijtswygamegf.leiting.com\"; public static var protocol:String=\"https\";");
        try (var stream = new FileOutputStream("assets/main.swf")) {
            swf.saveTo(stream);
        }
        System.exit(0);
    }

    static void add(SWF swf, String pkg, String name, String fields) throws Exception {
        DoABC2Tag tag = new DoABC2Tag(swf);
        swf.addTag(tag);
        var index = swf.getAbcIndex();
        index.selectAbc(tag.getABC());
        ActionScript3Parser.compile("package pinball.config." + pkg + " { public class " + name + " { " + fields + " } }",
            tag.getABC(), index, name + ".as", 0, 0, false, null);
        tag.setModified(true);
    }
}
