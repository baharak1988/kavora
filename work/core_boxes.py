import cv2, numpy as np, json
from concurrent.futures import ProcessPoolExecutor
TARGET=np.array([200,194,192],np.float32); BASE=np.array([200,193,190],np.float32); GAIN=TARGET/BASE
def one(i):
    rgb=cv2.imread(f'work/src/f_{i:04d}.png')[:,:,::-1].astype(np.float32)
    h,w=rgb.shape[:2]; out=np.clip(rgb*GAIN,0,255)
    d=np.abs(out-TARGET).max(2)
    m=(d>70).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    ys,xs=np.where(m>0)
    if len(xs)<20: return [0.0,0.0,1.0,1.0]
    x0,x1,y0,y1=int(xs.min()),int(xs.max())+1,int(ys.min()),int(ys.max())+1
    x0=max(0,x0-4);y0=max(0,y0-4);x1=min(w,x1+4);y1=min(h,y1+4)
    return [round(x0/w,4),round(y0/h,4),round((x1-x0)/w,4),round((y1-y0)/h,4)]
if __name__=='__main__':
    with ProcessPoolExecutor(max_workers=4) as ex: boxes=list(ex.map(one,range(361)))
    open('work/core_boxes.json','w').write(json.dumps(boxes))
    for mid,f0,f1 in [(1,0,29),(2,107,118),(3,194,222),(4,258,285),(5,353,360)]:
        b=np.array(boxes[f0:f1+1]); u=[b[:,0].min(),b[:,1].min(),(b[:,0]+b[:,2]).max()-b[:,0].min(),(b[:,1]+b[:,3]).max()-b[:,1].min()]
        print('moment',mid,'core union',[round(float(x),3) for x in u], boxes[f0], boxes[(f0+f1)//2], boxes[f1])
