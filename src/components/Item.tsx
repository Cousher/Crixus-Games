import { useState } from "react";
import Rarities from "./Rarities";
import { BsPinAngleFill } from "react-icons/bs";
import { fixItem } from "../services/users/UserServices";
import { RotatingLines } from "react-loader-spinner";
import { motion } from "framer-motion";

interface itemProps {
  item: {
    _id: string;
    name: string;
    image: string;
    rarity: string;
  };
  fixable?: boolean;
  setRefresh?: React.Dispatch<React.SetStateAction<boolean>>;
  size?: "small" | "large";
}

const Item: React.FC<itemProps> = ({ item, fixable, setRefresh, size = "large" }) => {
  const [hovering, setHovering] = useState<boolean>(false);
  const [loaded, setLoaded] = useState<boolean>(false);

  const fixPlayerItem = async (itemId: string) => {
    try {
      await fixItem(itemId);
      setRefresh && setRefresh((prev) => !prev);
    } catch (error) {
      console.error(error);
    }
  };

  const color = Rarities.find((rarity) => rarity.id.toString() == item?.rarity)?.color || "white";
  const ItemsWidthSize = size === "large" ? "w-32 md:w-44" : "w-24 md:w-32";
  const ItemHeightSize = size === "large" ? "h-32 md:h-44" : "h-24 md:h-32";

  return (
    <motion.div
      whileHover={{ scale: 1.05, boxShadow: `0px 4px 20px ${color}40`, borderColor: color, y: -4 }}
      transition={{ duration: 0.2 }}
      className={`group flex flex-col ${ItemsWidthSize} items-center justify-center bg-gradient-to-b from-[#1c1813] to-[#0a0807] rounded-xl relative border-2 border-transparent transition-all shadow-[0_4px_10px_rgba(0,0,0,0.5)]`}
      style={{
        borderBottomColor: color,
      }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div className="overflow-hidden relative">
        {!loaded && (
          <div className={`absolute inset-0 flex ${ItemsWidthSize} ${ItemHeightSize} items-center justify-center z-10`}>
            <RotatingLines
              strokeColor="grey"
              strokeWidth="5"
              animationDuration="0.75"
              width="50px"
              visible={true}
            />
          </div>
        )}
        <img
          decoding="async"
          src={item?.image}
          alt={item?.name}
          className={`${ItemsWidthSize} ${ItemHeightSize} hover:scale-105 transition-all object-contain ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
        <div
          className="w-auto"
          style={{
            boxShadow: `0px 0px 120px 80px ${color}`,
          }}
        />
      </div>
      {fixable && (
        <div
          className={`absolute top-1 right-1 transition-all ${hovering ? "opacity-100 " : "opacity-0 -translate-y-2"}`}
          onClick={() =>
            fixPlayerItem(item._id)
          }
        >
          <BsPinAngleFill className="text-2xl text-blue-500 hover:text-blue-300 transition-all cursor-pointer" />
        </div>
      )}
      <div className="flex gap-2 items-center -ml-1 max-w-[160px]">
        <div className={`w-1 h-1 md:h-2 md:w-2 aspect-square rounded-full`} style={{
          backgroundColor: color
        }} />
        <p className={`text-xs md:text-base py-2 max-h-[32px] md:max-h-none text-center 
        overflow-hidden truncate w-full max-w-[80px] md:max-w-none ${size === "large" ? "md:w-auto" : "md:w-20"}`}>
          {item?.name}
        </p>
      </div>
    </motion.div>
  );
};

export default Item;
